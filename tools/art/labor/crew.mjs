import {ink,paper,red,gold,navy,leaf,sea,path as p,line as l,oval as e,rect as b,group as g,at,rotate as turn,repeat,use,piece,star,flower} from './ink.mjs';

const honey='#efa456',sun='#ffcd72',shade='#cf6e40',dark='#994136',paw='#743640',peach='#f98160';
const coats=[red,sea,'#315086','#70aa68',navy,'#b87cbc','#98a344','#7da963'];
const uniform=[paper,'#64ccba','#507ad0',paper,'#ebce94','#ffb9ce','#f8daab',paper];

function headgear(n) {
  switch(n){
    case 0:return turn(-6,116,44,p('M64 56L51 14L136 11L174 41L146 51Z',paper),
      p('M51 14L101 38L136 11L138 33L87 47Z','#e0ac7b',2),
      p('M57 37L145 26L174 42L81 60Z',paper),l('M65 44L143 34L161 42',4,red));
    case 1:return p('M58 49C64 1 138 -7 165 34L143 44L80 62Z',sea)
      +p('M78 43Q93 5 132 15L143 31Z','#65d2b8',0)
      +p('M83 47Q120 26 175 28Q203 33 176 42L128 53Z',gold)
      +l('M87 37Q113 14 140 22',3,paper);
    case 2:return turn(5,112,40,p('M52 54Q64 10 120 21L159 43L98 67Z',navy),
      p('M62 39Q97 14 130 33L78 50Z','#83bef3',0),p('M66 42Q127 22 184 46Q192 54 154 54L83 65Z',navy),
      l('M98 42L135 41',5,paper));
    case 3:return flower(83,45,.94,'#f37290')+flower(115,36,.68,gold)+p('M67 44Q32 25 49 17Q81 14 67 44',leaf,3);
    case 4:return p('M55 58L38 37Q61 1 122 10L170 26L155 49Z',navy)+l('M60 40Q113 18 156 31',5,'#7cb5e1')
      +p('M69 43Q113 30 158 34L180 46L159 51L76 60Z',ink)
      +l('M92 46L152 39',4,gold)+e(128,32,13,13,gold,3)+star(128,32,10);
    case 5:return p('M64 54Q40 18 68 13Q93 9 88 42L115 63Z','#e15b83')
      +p('M73 53Q55 22 29 37Q21 60 73 53Z',red)+p('M48 61Q102 13 166 44L147 61Q114 42 58 76Z','#dc477c')
      +repeat(5,i=>e(70+18*i,[56,47,44,43,46][i],4,4,paper));
    case 6:return turn(-8,90,40,p('M48 54Q63 8 119 14Q150 14 158 43Z','#d68438')+b(52,34,108,21,7,'#b14b3d')
      +repeat(10,i=>l('M'+(60+i*10)+' 40l-1 9',3,'#e79656'))+e(84,16,14,11,gold,3));
    case 7:return turn(-8,110,50,p('M52 53L60 24Q82 -1 134 16L151 46Z',gold),
      l('M66 29Q105 16 136 26',2,'#bd7029'),p('M56 34L144 29L152 44L54 52Z',leaf,3),
      p('M24 64Q32 39 139 37Q184 36 197 53Q185 61 147 53Q113 49 51 73Z','#ffda77'),
      l('M37 60Q93 36 180 47',2,'#c77f32'),flower(73,40,.46,'#f4a9a1'));
  }
}
function face(n) {
  return [
    e(144,59,17,21,honey,4),e(141,59,10,14,paw),
    p('M49 91L38 95L49 79L40 76L60 63Q77 34 120 37Q151 36 168 62Q193 64 205 84Q211 99 207 122Q200 152 155 156L107 156Q65 150 43 124L50 123L37 109L46 109L35 99Z',honey,5),
    p('M46 106Q81 137 110 138L188 137Q164 160 104 152Q66 148 49 125L57 127L41 111L49 113Z',shade,0),
    p('M70 69Q99 40 142 51L162 65Q132 53 108 65L97 61L82 73Z',sun,0),
    p('M57 72Q34 55 48 39C62 27 77 46 75 62',honey,4),
    p('M57 63Q44 50 56 47Q66 47 68 60',paw,2),
    p('M124 91Q124 74 135 69Q179 56 198 77Q216 94 205 126Q193 150 157 150Q121 145 124 91',shade,3),
    p('M170 66Q202 64 207 93L204 122Q200 136 174 140Z','#b95538',0),
    l('M171 71Q177 93 174 113',2,dark),
    turn(-40,152,85,e(152,85,3.5,8)),turn(22,190,82,e(190,82,3.5,7.5)),
    e(78,106,17,8,peach),l('M58 93L71 97M58 103L70 104M62 115L75 111M97 132L104 136M92 136L96 139',2.5),
    l('M135 80Q139 76 145 76',3,sun),l('M54 85L61 79M69 82L72 76M79 72L83 67',2.5,dark),
    headgear(n),
  ].join('');
}
function mood(type) {
  const laugh=type==='yay',sad=type==='oops';
  return (laugh||type==='blink'?l('M93 86Q101 '+(laugh?68:90)+' 110 83',5):
    e(102,83,8,11)+e(104,78,3,3,paper)+e(99,86,1.5,1.4,sun))
    +l(sad?'M88 71Q98 73 105 64':type==='work'?'M89 65L111 71':'M89 71Q98 64 107 67',3.5)
    +(laugh?p('M135 110Q163 125 181 105Q179 139 159 141Q143 137 135 110',ink)+p('M147 129Q155 120 172 129Q160 149 147 129',peach,2):
      l(sad?'M143 125Q157 113 177 119':'M133 107Q145 129 173 113Q182 117 190 109',3.6))
    +(sad?p('M72 67Q53 88 72 91Q91 88 72 67','#8bd4df',3):'');
}
function torso(n) {
  const a=coats[n],u=uniform[n];
  return [
    p('M57 126Q33 144 39 200Q43 231 97 228L149 227Q175 210 160 164L142 132Z',u,5),
    p('M47 164Q48 220 151 204L151 223Q112 231 57 220Q34 202 47 164',a,0),
    p('M79 130L88 168L59 207Q99 229 163 216Q169 174 143 137L132 145L140 163L105 164L94 127Z',a),
    l('M74 209Q117 221 156 210',2,paper),
    n===0?repeat(5,i=>l('M'+(94+i*14)+' 168l-5 41',5,paper)):
      p('M116 183L152 181L150 203Q133 213 115 202Z',u,3)+l('M124 187L145 186',2,a),
    n===1?p('M32 125L66 120L78 181L26 186Q11 173 17 144Z',gold)+p('M15 139L68 127L76 147L23 162Z',red)+b(33,147,14,15,2,paper,3):'',
    n===6?p('M49 139Q108 166 152 140L156 157Q110 178 46 155Z','#839336')+l('M72 151L74 158M86 154L88 161M102 154L104 164M116 155L118 164',2,ink):'',
    e(146,171,5,5,gold,2),
  ].join('');
}
function arm(n,x,y,sleeve,present) {
  const rad=present?17:16;
  return at(x,y,
    p('M-50 -6Q-37 -30 -4 -16L-1 11Q-35 22 -48 12Z',honey,4),
    p('M-77 -24Q-49 -36 -33 -19L-41 20Q-76 25 -82 3Q-83 -18 -77 -24',sleeve,4),
    l('M-48 -16L-55 14',4,coats[n]),e(0,0,rad+4,rad,paw,4),
    p('M-18 3Q-7 -21 12 -8L5 -13L-5 -14Z',dark,0),
    l('M-6 15L-6 8M4 14L4 7M13 12L12 7',2.6));
}
export function crew(n) {
  const library=piece('face',face(n))+piece('coat',torso(n))+
    ['calm','work','blink','yay','oops'].map(m=>piece(m,mood(m))).join('')+
    piece('near',arm(n,136,181,uniform[n],false))+piece('far',arm(n,187,173,coats[n],true));
  const frames=repeat(12,i=>{
    const lift=[0,1,2,1,0,-2,-4,-1,3,6,2,-4][i];
    const reach=[0,2,4,1,-5,13,22,10,13,18,9,-5][i];
    const bent=[0,-1,-3,0,18,-5,-17,-4,-28,-38,-22,20][i];
    const angle=[-1,0,1,0,4,6,3,0,-3,-5,-3,4][i];
    const mood=i===3?'blink':i<4?'calm':i<8?'work':i<11?'yay':'oops';
    const stride=[-9,0,9,0,-4,0,4,0,0,0,0,0][i];
    const boot=(x,y)=>at(x,y,p('M-14 -22L14 -21L17 -9Q37 -6 29 6L-21 5Z',paw,4),l('M14 0L14 5M22 1L22 5',2));
    return at(i%4*256,Math.floor(i/4)*256,
      g('translate(8 9) scale(.936)',
      boot(74+stride,239-Math.max(0,-stride)),boot(131-stride,239-Math.max(0,stride)),
      at(0,-lift,
        at(reach,bent,use('far')),use('coat'),
        turn(angle,99,139,use('face'),use(mood)),
        at(reach,bent*.55,use('near'))),
      mood==='yay'?star(218,52,14,gold)+star(229,73,9,paper):''));
  });
  return '<defs>'+library+'</defs>'+frames;
}
