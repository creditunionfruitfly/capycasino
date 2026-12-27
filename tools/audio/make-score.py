"""Compile the house band's lead sheets to type-1 MIDI, with guide-tone voicings."""
from collections import defaultdict
from itertools import combinations
from pathlib import Path
import json
import struct

PPQ = 480
MUSIC = Path('public/assets/audio/music')
BANK = 'public/assets/audio/banks/yuzu-house-band.sf3'
MAJOR = [0, 2, 4, 5, 7, 9, 11]
MINOR = [0, 2, 3, 5, 7, 8, 10]
QUALITY = {'M': (4, 7, 11), 's': (4, 7, 9), 'm': (3, 7, 10),
           'n': (3, 7, 11), 'q': (3, 7, 9), 'd': (4, 7, 10), 'h': (3, 6, 10), 'o': (3, 6, 9)}
LAYER_NAMES = {'heat_25': 'The rail tightens', 'heat_50': 'Minor lights',
               'heat_75': 'Footsteps between changes', 'debt_red': 'Carbon-copy shadow'}
CAPTIONS = {'swing': 'muted brass and walking bass', 'waltz': 'a brushed lounge waltz',
    'bossa': 'bright syncopated mallets and guitar', 'cool': 'a cool, unhurried jazz trio',
    'velvet': 'flugelhorn over electric piano and strings', 'garden': 'flute and nylon guitar by the water',
    'shout': 'brass shouts and handclaps', 'noir': 'a low saxophone and finger snaps',
    'box': 'thin organ and a small rhythm box', 'mambo': 'brass over piano montuno and timbales',
    'strut': 'a light-stepping counter melody', 'shuffle': 'woodblock cues mark each cut and riffle'}
PANS = [72, 49, 60, 83, 40, 69, 57, 55, 64, 65]
PROGRAM_NAMES = {0:'Felt grand',4:'Velvet tines',10:'Bell tree',11:'Motor vibes',12:'Bamboo bars',
    16:'Service organ',24:'Cedar nylon',32:'Upright bass',48:'Veiled strings',56:'Cup flugelhorn',
    57:'Slide trombone',59:'Velour mute',61:'Shout section',66:'Tenor reed',67:'Baritone reed',
    73:'Garden flute',96:'Room ballast'}

def variable(n):
    result = [n & 127]
    while n > 127:
        n >>= 7
        result.insert(0, (n & 127) | 128)
    return bytes(result)

def meta(kind, value):
    if isinstance(value, str):
        value = value.encode('ascii')
    return bytes([255, kind]) + variable(len(value)) + value

def track(events, end):
    payload = bytearray()
    last = 0
    for tick, order, message in sorted(events):
        payload.extend(variable(tick-last) + message)
        last = tick
    payload.extend(variable(end-last) + meta(47,b''))
    return b'MTrk' + struct.pack('>I',len(payload)) + payload

def provenance(path, source, tool):
    Path(str(path)+'.prov.yaml').write_text(
        f'source: {json.dumps(source)}\ntool: {json.dumps(tool)}\ndate: "2026-12-10"\nlicense: original\nauthor_role: composer\n')

class Piece:
    def __init__(self, id, title, bpm, meter, bars, loop, caption):
        self.id, self.title, self.bpm, self.meter = id, title, bpm, meter
        self.bars, self.loop, self.caption = bars, loop, caption
        self.tempos, self.markers, self.notes = [(0,bpm)], [], defaultdict(list)

    def note(self, channel, program, beat, duration, key, velocity):
        end = self.bars*self.meter*PPQ
        tick = max(0,round(beat*PPQ))
        stop = min(end, tick+max(1,round(duration*PPQ)))
        if tick < stop:
            self.notes[channel,program].append((tick,stop,int(key),int(velocity)))

    def write(self):
        beats = self.bars*self.meter
        end = beats*PPQ
        conductor = [(0,0,meta(3,self.title)),(0,1,meta(88,bytes([self.meter,2,24,8])))]
        durations = [round(60_000_000/bpm) for _,bpm in self.tempos]
        seconds = 0
        for i,(beat,bpm) in enumerate(self.tempos):
            conductor.append((round(beat*PPQ),2,meta(81,durations[i].to_bytes(3,'big'))))
            stop = self.tempos[i+1][0] if i+1 < len(self.tempos) else beats
            seconds += (stop-beat)*durations[i]/1e6
        markers = ['LOOP_START','LOOP_END'] if self.loop else ['CUE_START','CUE_END']
        for beat,label in [(0,markers[0]),(beats,markers[1]),*self.markers]:
            conductor.append((round(beat*PPQ),3,meta(6,label)))
        tracks, changes = [track(conductor,end)], []
        used = set()
        for (channel,program),notes in self.notes.items():
            assert channel not in used, (self.id,channel,program)
            used.add(channel)
            events = [(0,0,meta(3,'House percussion' if channel==9 else PROGRAM_NAMES[program])),
                      (0,1,bytes([192+channel,program])),(0,2,bytes([176+channel,10,PANS[channel]]))]
            for tick,stop,key,velocity in notes:
                events.extend([(tick,4,bytes([144+channel,key,velocity])),(stop,3,bytes([128+channel,key,0]))])
                changes.extend([(tick,1),(stop,-1)])
            tracks.append(track(events,end))
        peak = active = 0
        for tick,delta in sorted(changes):
            active += delta
            peak = max(peak,active)
        path = MUSIC / (self.id+'.mid')
        path.write_bytes(b'MThd'+struct.pack('>IHHH',6,1,len(tracks),PPQ)+b''.join(tracks))
        provenance(path,self.title+'; original Capy Casino score','tools/audio/make-score.py and audio/lead-sheets.txt')
        for ext in ['webm','m4a']:
            provenance(path.with_suffix('.'+ext),f'Original performance of {path.name} through yuzu-house-band.sf3',
                       'tools/audio/render-score.mjs, SpessaSynth core and FFmpeg')
        return dict(id=self.id,title=self.title,status='ready',trigger='deferred',midi=str(path),
                    fallback={key:'audio/music/'+self.id+'.'+ext for key,ext in [('opus','webm'),('aac','m4a')]},
                    meter=[self.meter,4],tempoBpm=self.bpm,bars=self.bars,loop=self.loop,
                    loopMarkers=markers,seconds=round(seconds,6),peakVoices=peak,caption='['+self.caption+']')

def voicing(root, intervals, previous):
    classes = {(root+i)%12 for i in intervals}
    options = [v for v in combinations(range(52,72),3) if {p%12 for p in v} == classes and v[2]-v[0]<=13]
    return min(options,key=lambda v:sum(abs(a-b) for a,b in zip(v,previous)))

def arrange(row, variant=None):
    id,title,key,tempo,meter,groove,lead,comp = row[0]
    tempo,meter,lead,comp = map(int,[tempo,meter,lead,comp])
    chords,melody = row[1:]
    bars = len(chords)
    assert len(melody)==bars and all(len(phrase)==meter*2 for phrase in melody)
    tonic = {'C':60,'F':65,'G':67,'Dm':62,'Am':57}[key]
    minor = key.endswith('m') or variant=='heat_50'
    scale = MINOR if minor else MAJOR
    if variant=='heat_75':
        tempo = round(tempo*1.06,2)
    piece = Piece(id if not variant else variant+'_'+id, title if not variant else LAYER_NAMES[variant]+' - '+title,
                  tempo,meter,bars,True,CAPTIONS[groove] if not variant else LAYER_NAMES[variant])
    prev = (55,60,65)
    swing = .62 if groove in ['swing','cool','noir','strut'] else .5
    for bar,(symbol,phrase) in enumerate(zip(chords,melody)):
        start = bar*meter
        degree,quality = int(symbol[0])-1,symbol[1]
        root = tonic + scale[degree]
        if variant=='heat_50' and not key.endswith('m'):
            quality = ['m','h','M','m','d','M','d'][degree]
        if variant=='heat_50' and key.endswith('m') and degree in [0,3,4]:
            quality = {0:'n',3:'q',4:'d'}[degree]
        chord = voicing(root,QUALITY[quality],prev)
        prev = chord
        bass = 36+root%12
        next_degree = int(chords[(bar+1)%bars][0])-1
        next_bass = 36 + (tonic+scale[next_degree])%12
        def play(channel,program,beat,length,pitch,vel):
            piece.note(channel,program,start+beat,length,pitch,vel)
        def drum(beat,key,velocity,length=.13):
            play(9,0,beat,length,key,velocity)
        if variant=='debt_red':
            # An identifying minor third, falling semitone and a breath; follows each local root.
            if bar%4==0:
                for beat,key,length in [(0,bass+12,1.10),(1.5,bass+15,.42),(2,bass+14,.73)]:
                    play(0,67,beat,length,key,65)
            if bar%4==2:
                play(0,67,.5,1.2,bass+12,55)
            continue
        if variant=='heat_25':
            for beat in range(meter):
                drum(beat+.5,42,56 if beat%2 else 47)
            if bar%2==0:
                for p in (chord[0]+12,chord[1]+12):
                    play(0,59,meter-1.5,.23,p,72)
            continue
        if variant=='heat_75':
            for beat in range(meter):
                pitch=[bass,bass+7,bass+10,next_bass-1][beat] if meter==4 else [bass,bass+7,next_bass-1][beat]
                play(0,32,beat,.68,pitch,82 if beat==0 else 69)
            continue
        # Lead-sheet eighths get swing placement, articulation and small phrase accents.
        for i,letter in enumerate(phrase):
            if letter in '.-':
                continue
            j = i+1
            while j<len(phrase) and phrase[j]=='-':
                j+=1
            onset = i//2+(swing if i%2 else 0)
            stop = j//2+(swing if j%2 else 0)
            if letter in 'vx':
                offset = -1 if letter=='v' else 6
            else:
                d = int(letter,16)-1
                offset = scale[d%7]+12*(d//7)
                if variant=='heat_50' and key.endswith('m') and d%7==6:
                    offset += 1
            reg = -12 if lead in (66,67) else 0
            play(0,lead,onset,(stop-onset)*(.89 if stop-onset>=1 else .76),tonic+offset+reg,83+(3 if i==0 else 0)-(i%3)*3)
        if groove in ('swing','shout','strut'):
            line = [bass,bass+QUALITY[quality][0],bass+7,next_bass-1]
        elif groove=='mambo':
            line = [bass,None,bass+7,next_bass]
        else:
            line = [bass,None,bass+7,None][:meter]
        for beat,p in enumerate(line):
            if p is not None and (groove!='waltz' or beat==0):
                play(2,32,beat+(.5 if groove=='mambo' and beat==3 else 0),.85 if groove!='noir' else 1.3,p,84 if beat==0 else 72)
        stabs = {'waltz':[1,2], 'swing':[1+swing,3] if bar%2==0 else [.0,2+swing],
            'strut':[.5,2.5], 'bossa':[0,1.5,3] if bar%2==0 else [.5,2,3.5],
            'garden':[.5,2], 'box':[.5,2.5], 'shout':[1,2.5], 'mambo':[0,1.5,2.5,3.5],
            'cool':[.0,2+swing] if bar%2==0 else [1+swing], 'noir':[.5] if bar%2==0 else [2.5],
            'velvet':[0,2.5], 'shuffle':[.5,2.5]}[groove]
        for k,beat in enumerate(stabs):
            for n,p in enumerate(chord):
                if groove=='mambo' and (k+n)%3==0:
                    continue
                play(1,comp,beat+(.025*n if comp==24 else 0),
                     1.24 if groove=='velvet' else .67 if groove in ['noir','garden','cool'] else .31,p,59+(bar+k)%4)
        if groove=='velvet':
            play(3,48,0,3.65,chord[2]+12,52)
        if groove=='garden' and bar%4==0:
            drum(1.3,82,42,.60)
            if bar%8==4:
                drum(3,83,52,.17)
                drum(3.36,83,44,.19)
        if groove=='bossa' and bar%8==7:
            for beat,p in [(2.5,tonic+12),(2.75,tonic+14),(3,tonic+19)]:
                play(3,10,beat,.20,p,57)
        if groove=='shout' and bar%4 in [1,3]:
            for p in chord[:2]:
                play(3,57,2.5,.34,p,67)
        if groove=='shuffle':
            for beat,stroke in enumerate(['RIFFLE','STRIP','CUT','BOX']):
                piece.markers.append((start+beat,stroke))
                drum(beat,[38,69,37,75][beat],83 if beat==2 else 67)
        elif groove in ['bossa','garden','mambo','box']:
            for eighth in range(8):
                drum(eighth*.5,69 if groove!='box' else 42,49+12*(eighth%2))
            for beat in ([0,1.5,3] if bar%2==0 else [1,2]):
                drum(beat,60 if groove=='mambo' else 75,66 if groove!='garden' else 45)
            if groove=='mambo':
                drum(2,61,79)
                drum(3.5,65,77)
        elif groove=='noir':
            drum(1.02,76,64)
            drum(3.03,76,57)
        else:
            for beat in range(meter):
                drum(beat,46 if beat%2==0 else (39 if groove=='shout' else 38),46+11*(beat%2))
                if groove in ['swing','shout'] and beat%2:
                    drum(beat+swing,42,55)
    cue=piece.write()
    if not variant:
        cue['trigger'] = 'menu' if id=='menu' else 'labor' if id.startswith('job_') else 'deferred' if id=='poker_battle' else 'zone'
        cue['zone']=id
    if id=='job_card_shuffler':
        cue['rhythmMarkers'] = ['RIFFLE','STRIP','CUT','BOX']
    return cue

def event(id,title,bpm,meter,bars,caption,parts):
    piece=Piece(id,title,bpm,meter,bars,False,caption)
    for channel,program,notes in parts:
        for beat,pitch,duration,velocity in notes:
            piece.note(channel,program,beat,duration,pitch,velocity)
    return piece.write()

def horn_line(pattern,program=61,velocity=89):
    return [(0,program,[(beat,pitch,length,velocity) for beat,pitch,length in pattern]),
            (1,57,[(beat,pitch-8,length*.9,velocity-14) for beat,pitch,length in pattern]),
            (2,32,[(beat,pitch-24,max(.18,length*.68),velocity-6) for beat,pitch,length in pattern])]

def drum_part(notes):
    return (9,0,[(beat,key,duration,velocity) for beat,key,velocity,duration in notes])

def special_music():
    kill = Piece('kill_screen','The House Pianist Goes Home',59,4,4,False,'a solo piano trails off; one low trombone answers')
    kill.tempos = [(0,59),(2,50),(4,63),(6,43),(8,51),(10,36),(12,42),(14,31)]
    for beat,pitches,length,velocity in [(0,[48,64],1.28,72),(1.63,[67],.7,63),(2.6,[62],1.1,62),
            (4,[45,60,64],1.6,66),(5.85,[59],.9,57),(7.4,[55],.51,51),
            (8.25,[50,57,65],1.5,61),(10.1,[43,59,62],1.45,57),(12,[48,55,60],2.7,51)]:
        for i,p in enumerate(pitches):
            kill.note(0,0,beat+i*.065,length,p,velocity-2*i)
    kill.note(1,57,12.6,.72,52,69)
    kill.note(1,57,13.7,1.75,48,57)
    cue=kill.write()
    cue['timing']='free'
    cue['tempoMap']=[{'beat':beat,'bpm':bpm} for beat,bpm in kill.tempos]
    cash=event('cash_out','A Button for the Doorman',140,4,2,'the band signs off with a short brass chord',
               horn_line([(0,67,.44),(.75,69,.21),(1.5,72,.35),(2.5,76,.44),(3,74,.38),(4,72,1.55)])+
               [(3,0,[(4,p,1.4,72) for p in [60,64,69,74]]) ,drum_part([(0,36,73,.2),(2.5,39,73,.18),(4,54,72,.4)])])
    hum=Piece('surround_hum','Under the Fluorescents',90,4,2,True,'fluorescent lights hum')
    for beat in [0,4]:
        hum.note(0,96,beat,4,35,37)
        hum.note(1,96,beat,4,47,24)
    return cue,cash,hum.write()

def make_stingers(cash):
    entries=[
      event('net_loss','A Quiet Tick',120,1,1,'a soft tick', [drum_part([(0,37,46,.06)])]),
      event('break_even','One Bell',112,2,1,'one bell', [drum_part([(0,81,72,.70)])]),
      event('win_small','Pocket Change',144,2,1,'a short chime run',[(0,11,[(0,72,.21,74),(.35,76,.23,77),(.7,79,.55,80)])]),
      event('win_medium','Silver Rain',138,4,1,'bell tree, vibraphone and falling coins',[
          (0,10,[(i/6,84+i,.18,67+i) for i in range(5)]),
          (1,11,[(.5+i/3,p,.52,80) for i,p in enumerate([60,64,67,74,76,79])]),
          drum_part([(1+i*.125,80,74-2*i,.09) for i in range(14)])]),
      event('jackpot','Balcony Ovation',148,4,2,'a brass fanfare and a burst of applause',
          horn_line([(0,72,.32),(.5,72,.32),(1,76,.52),(2,79,.49),(2.75,81,.23),(3.5,84,1.8)])+
          [(3,11,[(i*.25,p,.31,75) for i,p in enumerate([60,64,67,72,76,79,84])]),
           drum_part([(0,36,92,.12),(3.5,54,85,.6)]+[(4+i*.19,39,62+(i*7)%24,.12) for i in range(18)])]),
      event('blackjack','Twenty-One on Felt',142,3,1,'a muted-brass flourish',
          [(0,59,[(0,64,.29,81),(.5,67,.29,84),(1.25,71,.23,81),(1.75,72,.78,83)]),
           (1,0,[(1.75,p,.8,66) for p in [55,64,69]])]),
      event('battle_start','Across the Felt',180,4,1,'timbales call the brass in',
          horn_line([(1.5,62,.35),(2,65,.35),(2.5,68,.65)])+[drum_part([(i*.25,65 if i%2 else 60,68+i*3,.12) for i in range(6)])]),
      event('battle_won','The Button Returns',168,4,1,'a bright brass answer',
          horn_line([(0,65,.25),(.5,69,.28),(1,72,.5),(2,77,1.05)])+[drum_part([(2,54,66,.33)])]),
      event('battle_lost','A Chair Pushes Back',96,3,1,'a low reed falls quiet',[
          (0,67,[(0,48,.75,69),(1.25,47,.64,59),(2,45,.74,51)])]),
      event('timeout_release','The Lift Opens',112,3,1,'two soft electric piano notes',
          [(0,4,[(0,67,.58,66),(1,60,1.25,68)])]),
      cash,
    ]
    for cue in entries:
        cue['quantization']='beat'
    return entries

def main():
    path = Path('audio/cues.json')
    legacy=dict(id='lounge_m0',zone='legacy',title='Eight Bars at the Lounge',status='ready',trigger='legacy',
        bank='public/assets/audio/banks/placeholder-piano.sf3',midi=str(MUSIC/'lounge-eight-bars.mid'),
        fallback={'opus':'audio/music/lounge-eight-bars.webm','aac':'audio/music/lounge-eight-bars.m4a'},
        meter=[3,4],tempoBpm=96,bars=8,loop=True,loopMarkers=['LOOP_START','LOOP_END'],seconds=15,
        peakVoices=4,caption='[soft lounge waltz]')
    lines=[line for line in Path('audio/lead-sheets.txt').read_text().splitlines() if line and not line.startswith('#')]
    rows=[([s.strip() for s in lines[i].split('|')],lines[i+1].split(),lines[i+2].split()) for i in range(0,len(lines),3)]
    cues=[arrange(row) for row in rows]
    kill,cash,hum=special_music()
    zone_groups={
        'grand_lobby':['Grand Lobby'], 'cashier_cage':['Cashier Cage'], 'staff_corridor':['Staff Corridor and Ledger Office'],
        'main_pit':['The Money Wheel','Main Pit','Blackjack','Roulette','Baccarat','Craps','Sic Bo','Carnival Tables'],
        'poker_room':['Poker Room'], 'sportsbook':['Sportsbook and Racebook'],
        'vip_lounge':['Hot Spring VIP Lounge','Lounge Bar','Keno Lounge'],
        'onsen':['Yuzu Onsen Spa','Grazing Garden'], 'loan_booth':['Loan Shark Booth'], 'timeout_room':['Security and Time Out'],
        'slot_floor':['Yuzu Fever Steppers','Video Slots','Video Poker','Lily Pad Link Progressives','Grand Capybara Mega-Jackpot','Electronic Table Games']}
    layers=[]
    layer_settings={
        'heat_25': dict(when={'heatAtLeast':25},parts=['muted trumpet stabs','tight hi-hat']),
        'heat_50': dict(when={'heatAtLeast':50},harmony='parallel minor'),
        'heat_75': dict(when={'heatAtLeast':75},parts=['walking bass tension'],tempoMultiplier=1.06),
        'surround': dict(when={'event':'surround'},downbeatSting='brass',after='fluorescent hum'),
        'debt_red': dict(when={'debtInRed':True},parts=['baritone sax motif'],gainFollows='enforcer proximity')}
    for id,info in layer_settings.items():
        if id=='surround':
            item=event('surround','Brass at the Door',96,2,1,'the band strikes once, then falls silent',
                [(0,61,[(0,p,.30,95) for p in [55,61,67]]),(1,57,[(0,43,.32,86)])])
            item.update(afterCue='surround_hum',quantization='downbeat')
        else:
            variants={row[0][0]:arrange(row,id) for row in rows if row[0][0] in zone_groups}
            item=dict(variants['main_pit'],id=id,variants=variants,quantization='nextBar')
            item['mode']='replacement' if id=='heat_50' else 'overlay'
        layers.append({**info,**item})
    cash['trigger']='cashier'
    stingers=make_stingers(cash.copy())
    conditions={'net_loss':'net result below zero','break_even':'net result equals zero',
        'win_small':'positive net result up to and including five times the bet',
        'win_medium':'net result over five and up to and including fifty times the bet',
        'jackpot':'positive net result and either a jackpot or net result over fifty times the bet',
        'blackjack':'winning blackjack with positive net result'}
    for s in stingers:
        if s['id'] in ('net_loss','break_even','win_small','win_medium','jackpot'):
            s['trigger']='settlement'
        if s['id'] in conditions:
            s['when']=conditions[s['id']]
    manifest=dict(schemaVersion=1,bank=dict(file=BANK,maxBytes=12000000,status='ready'),quantization='nextBar',
        voiceCaps=dict(desktop=64,phone=32,lowPhone=24),zoneCues={zone:id for id,zones in zone_groups.items() for zone in zones},
        cues=[legacy,*cues,kill,cash,hum],layers=layers,stingers=stingers)
    path.write_text(json.dumps(manifest,indent=2)+'\n')
    provenance(BANK,'Original models of 17 pitched colors and 20 percussion sounds; 86 individually synthesized recordings',
               'tools/audio/make-bank.mjs; FFmpeg libvorbis and SpessaSynth SF3 writer')
    print(f'{len(cues)+3} new cues, {len(layers)} adaptive layers, {len(stingers)} stingers')

if __name__=='__main__':
    main()
