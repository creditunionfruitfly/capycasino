"""Write the original M0 eight-bar lounge sketch without third-party MIDI tools."""
from pathlib import Path

TPQ = 480
BAR = 3 * TPQ


def varlen(value):
    out = [value & 0x7f]
    value >>= 7
    while value:
        out.insert(0, (value & 0x7f) | 0x80)
        value >>= 7
    return bytes(out)


def track(events):
    data = bytearray()
    previous = 0
    for tick, order, message in sorted(events):
        data.extend(varlen(tick - previous))
        data.extend(message)
        previous = tick
    data.extend(b'\x00\xff\x2f\x00')
    return b'MTrk' + len(data).to_bytes(4, 'big') + data


def note(events, tick, duration, pitch, velocity, channel=0):
    events.append((tick, 1, bytes([0x90 | channel, pitch, velocity])))
    events.append((tick + duration, 0, bytes([0x80 | channel, pitch, 0])))


def meta(kind, value):
    encoded = value.encode('ascii')
    return bytes([0xff, kind]) + varlen(len(encoded)) + encoded


conductor = [
    (0, 0, meta(0x03, 'M0 Lounge Waltz')),
    (0, 1, b'\xff\x51\x03\x09\x89\x68'),  # 625000 us/quarter = 96 BPM
    (0, 2, b'\xff\x58\x04\x03\x02\x18\x08'),
    (0, 3, meta(0x06, 'LOOP_START')),
    (8 * BAR, 0, meta(0x06, 'LOOP_END')),
]

# Original melody: question, falling answer, and a varied return.
melody = [
    [(0, 76, 300), (480, 79, 270), (960, 81, 430)],
    [(0, 79, 300), (480, 76, 270), (960, 74, 430)],
    [(0, 72, 300), (480, 76, 270), (960, 79, 430)],
    [(0, 77, 300), (480, 74, 270), (960, 71, 430)],
    [(0, 76, 300), (480, 79, 270), (960, 84, 430)],
    [(0, 81, 300), (480, 79, 270), (960, 76, 430)],
    [(0, 77, 300), (480, 74, 270), (960, 72, 430)],
    [(0, 71, 300), (480, 74, 270), (960, 72, 430)],
]
lead = [(0, 0, meta(0x03, 'Lounge melody')), (0, 1, b'\xc0\x00')]
for bar, notes in enumerate(melody):
    for offset, pitch, length in notes:
        note(lead, bar * BAR + offset, length, pitch, 72)

# The bass and lightly voiced offbeats give the 3/4 pulse without percussion.
roots = [48, 45, 50, 43, 48, 45, 50, 43]
chords = [[60, 64, 71], [57, 60, 64], [57, 60, 65], [59, 62, 65]]
rhythm = [(0, 0, meta(0x03, 'Bass and offbeat chords')), (0, 1, b'\xc1\x00')]
for bar, root in enumerate(roots):
    start = bar * BAR
    note(rhythm, start, 420, root, 65, 1)
    for beat in (480, 960):
        for pitch in chords[bar % 4]:
            note(rhythm, start + beat, 210, pitch, 43, 1)

tracks = [track(conductor), track(lead), track(rhythm)]
header = b'MThd' + (6).to_bytes(4, 'big') + (1).to_bytes(2, 'big') + len(tracks).to_bytes(2, 'big') + TPQ.to_bytes(2, 'big')
Path('public/assets/audio/music/lounge-eight-bars.mid').write_bytes(header + b''.join(tracks))
