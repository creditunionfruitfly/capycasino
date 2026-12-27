import {ink,paper,red,gold,navy,leaf,sea,path as p,line as l,oval as e,rect as b,group as g,at,rotate as turn,repeat,star,flower} from './ink.mjs';

const hot='#f7794e',pine='#18646a',water='#60ceeb',mint='#97dbbd',tan='#e39956',peach='#ffa1a1',metal='#9ba4be',pink='#dd6499',lavender='#c3a1e3';
const rays=repeat(8,i=>turn(i*45,64,64,l('M64 32V9',7,gold)));
const bell=b(9,86,110,14,7,navy)+e(64,35,14,10,gold,4)+p('M16 83Q18 37 64 37Q110 37 112 83Z',gold,5)+l('M31 67Q34 53 52 50',7,paper)+l('M83 50Q97 58 100 72',6,tan);
const drop=p('M64 5Q107 64 104 83C98 135 27 135 24 83Q22 60 64 5',water,5)+l('M44 91Q32 79 53 49',8,paper);
const paw=at(64,63,e(0,14,35,31,'#743640',4),repeat(3,i=>e((i-1)*24,-8+7*Math.abs(i-1),12,20,'#994136',3)),e(0,21,17,12,peach));
const leaves=p('M65 109Q7 75 9 22Q75 22 65 109M65 90Q44 19 116 9Q124 64 65 90',leaf,4)+l('M62 115Q73 49 100 34M62 102L28 44',5,pine);
const wood=(x,y,w,h)=>b(x,y,w,h,5,tan)+l('M'+(x+6)+' '+(y+7)+'h'+(w-13),3,'#ffcf86');
const stamp=(x,y)=>at(x,y,e(0,0,20,20,red,3),star(0,0,17,paper));

function diner(){
  const wrap=p('M5 86L25 35L101 35L123 89L98 107L27 107Z',paper)+l('M12 84L29 100H96L117 87',4,red);
  return [
    p('M13 57Q10 47 28 46L100 46Q119 46 115 58L111 79Q108 92 96 92H34Q18 91 17 81Z',tan,5)+b(13,43,102,25,12,gold)+l('M25 53H77',5,paper),
    b(8,46,112,47,21,'#78342f',5)+b(9,39,110,39,20,'#a44a34')+repeat(5,i=>l('M'+(28+18*i)+' 48l-10 18',5,'#683435'))+l('M28 83H56M79 82H95',3,hot),
    p('M10 68Q0 48 24 50Q23 27 46 40Q58 18 77 37Q99 20 106 50Q129 44 118 66Q130 91 103 83Q92 109 69 85Q53 106 35 83Q6 97 10 68',leaf,5)+l('M18 66Q34 52 53 66Q72 82 103 48M38 44L51 64M81 44L74 66',6,'#abe15a'),
    e(64,72,56,23,'#a63437',5)+e(64,59,56,25,red,4)+e(64,59,41,15,hot,2)+repeat(6,i=>turn(i*60,64,59,e(64,50,4,3,gold))),
    p('M8 65L53 36L119 53L117 72L74 93L8 82Z','#df7427',5)+p('M8 63L51 32L118 52L108 60Q88 57 95 69L74 80Z',gold)+e(53,54,9,6,tan)+e(73,62,6,4,tan),
    p('M9 74C10 8 117 8 119 74Q119 92 103 92H23Q9 91 9 74',tan,5)+p('M12 66Q17 27 68 30Q106 31 116 67Q66 82 12 66',gold,0)+repeat(7,i=>turn(i*23,64,55,e(30+(i*29%65),43+(i%2)*14,6,2,paper))),
    wrap,wrap+p('M7 67L23 31H99L120 67L97 92H31Z',paper)+p('M24 31L63 76L101 31Z','#ffdd99')+stamp(64,64),
    bell, rays+p('M37 38L92 92M36 92L91 37','none',14,red),
    p('M39 14H107L97 70L61 83L31 67Z',metal)+l('M53 28L53 61M70 28L68 61M87 28L83 61',6)+l('M62 81L53 116',14)+l('M62 81L53 114',7,red),
    b(16,12,96,104,5,paper)+l('M22 24H106M22 107H106',4,red)+b(45,5,38,22,6,tan),
  ];
}
function street(){
  const awning=(d,color)=>p('M10 64L14 112H114L118 64Z',navy)+p(d,color,5)+l('M23 81H104',6,paper)+l('M30 91V104M49 91V104M67 91V104M86 91V104M103 91V104',4,'#78bce8');
  return [
    awning('M7 70Q7 9 64 9Q121 9 121 70Z',hot),
    awning('M6 70L64 8L122 70Z',gold),
    awning('M8 70V45H35V18H93V45H120V70Z',mint),
    e(64,64,57,57,'#4a4351',5)+e(64,64,45,45,paper,4)+repeat(10,i=>turn(i*36,64,64,l('M64 64V22',3,metal)))+e(64,64,11,11,tan,4)+l('M28 33Q45 12 66 13',4,paper),
    l('M12 84L39 27L74 85H12M39 27L98 39L74 85M111 82L90 12L77 14',11)+l('M12 84L39 27L74 85H12M39 27L98 39L74 85M111 82L90 12L77 14',5,red)+l('M24 23H50',12)+e(74,85,15,15,navy,4)+l('M74 85L63 113H53',6),
    e(38,94,16,17,navy,4)+e(91,94,16,17,navy,4)+l('M116 82H18L13 23H5',8)+wood(28,30,80,47)+l('M32 40L102 71M98 40L34 71',7,'#ab503b'),
    b(14,42,100,55,8,gold,5)+b(10,29,108,27,7,red,5)+b(53,29,22,68,2,paper)+stamp(64,64),bell,
    b(13,28,102,78,4,paper)+b(22,35,85,62,2,'#ffdda3',2)+l('M33 43H95',6,red),
    p('M31 102V45L61 20L93 45V102Z',red)+e(64,68,17,17,paper),paw,
    b(11,26,106,76,10,navy)+repeat(5,i=>l('M20 '+(37+i*14)+'h86',5,'#70aad6')),
  ];
}
function hall(){
  const mop=b(57,6,15,71,6,tan)+p('M28 72Q61 56 100 72L119 115Q86 124 21 118L8 112Z',paper)+repeat(7,i=>l('M'+(33+i*10)+' 80l'+(i-3)*4+' 29',5,water))+b(21,57,85,26,7,sea);
  return [mop,turn(-12,64,64,mop),
    p('M13 39H115L101 111H29Z',sea,5)+p('M19 47H93L84 109H32Z',mint,0)+e(64,39,52,17,water,4)+l('M21 52Q63 -31 107 52',6)+star(60,79,23),
    p('M19 112L48 15H83L111 112H82L76 96H52L48 112Z',gold,5)+l('M66 37V64',10)+e(66,80,6,6),
    p('M15 39Q1 14 31 24Q67 -3 87 32Q122 20 108 57Q141 94 94 93Q79 125 51 100Q7 118 17 81Q-5 53 15 39',hot,4)+l('M26 39Q39 40 41 28M93 77Q99 68 106 73',6,paper),
    e(64,73,23,34,ink)+repeat(3,i=>e(43+i*21,31-Math.sin(i*1.57)*8,8,12,ink)),
    b(6,24,116,80,8,'#a46052')+repeat(7,i=>l('M'+(18+i*15)+' 36v56',5,tan)),
    e(64,64,55,55,paper,4)+l('M21 64H107M64 21V107M21 64l13 13M21 64l13 -13M107 64L94 77M107 64L94 51M64 21l-13 13M64 21l13 13M64 107l13 -13M64 107l-13 -13',6,sea),drop,
    e(63,65,36,36,mint,4)+e(96,30,17,17,paper,3)+l('M41 57Q44 44 58 42',6,paper),paw,rays];
}
function florist(){
  const blade=a=>turn(a,64,64,p('M64 72L56 15Q79 15 72 93L58 96Z',metal)+e(64,98,16,18,pink,4)+e(64,98,7,9,paper,3));
  const shears=a=>blade(a)+blade(-a)+e(64,64,9,9,gold,4);
  return [shears(34),shears(5),
    ...[pink,gold,paper].map(c=>flower(64,64,2,c)),leaves,
    p('M10 43L88 16L112 63L53 119Z',paper)+p('M10 43L80 42L53 119Z',lavender)+l('M38 79L94 63',9,red),
    p('M9 46L54 56L113 35L102 63L119 78L60 74L6 89L19 66Z',pink)+b(49,42,31,40,6,'#fa9cbb'),
    b(6,40,116,48,6,gold)+repeat(11,i=>l('M'+(14+i*10)+' 42v'+(i%5?14:30),3)),
    b(31,6,66,115,29,sea)+b(42,13,44,102,20,mint,0)+star(65,43,19),paw,rays];
}
function post(){
  const mail=b(14,32,100,70,6,paper)+p('M15 33L64 75L113 33Z','#ffdd9e')+stamp(64,70);
  return [
    p('M13 115Q63 95 108 17Q11 10 24 84Z',leaf,6)+l('M13 115L85 35M56 69L59 44M55 71H76',6),
    p('M89 11C42 62 85 90 117 75C95 155 7 110 10 62Q15 2 89 11',gold,6)+star(97,40,23,ink),
    p('M19 55H109V111H78V75H52V111H19Z',hot,6)+p('M7 60L64 9L121 60Z',red,6)+e(64,39,8,8,paper,4),
    b(13,17,102,94,6,tan,5)+p('M17 22L112 22L107 36H22Z','#ffdb87',0)+l('M39 19V108M16 86H111',4,'#683838')+b(43,26,62,58,3,paper,3),
    b(26,77,76,37,6,red)+b(15,97,98,20,5,ink)+p('M42 78L49 58C18 45 43 11 64 11C86 11 111 45 79 58L85 78Z',red)+l('M46 37Q47 25 61 23',5,paper),
    p('M31 16L65 32L100 12L88 45Q144 112 86 118H35Q-9 118 40 44Z',tan)+l('M35 41L96 35',9,red)+at(20,27,g('scale(.65)',mail)),mail,
    b(8,23,112,86,10,red)+b(18,35,92,50,4,ink)+p('M19 38H109L90 62H37Z',metal),
    ...[0,-90,180].map(a=>turn(a,64,64,p('M7 64L59 14V44H117V84H59V114Z',paper,6))),paw,
  ];
}
function laundry(){
  const patterns=[e(45,42,12,12)+e(80,68,12,12),l('M32 38H95M32 69H95',15),checks(),
    e(44,38,10,10)+e(84,38,10,10)+e(64,69,10,10),l('M46 28V79M79 28V79',15),checks()+e(64,53,12,12,gold,3)];
  function checks(){return repeat(4,i=>repeat(4,j=>(j+i)%2?'':b(32+i*16,23+j*15,16,15,0,ink,0)));}
  const sock=(s,i)=>p('M30 16H98V90C98 117 67 117 31 117C6 117 1 94 30 83Z',[pink,sea,navy][i%3],5)
    +b(29,20,70,65,2,paper,3)+s+b(25,9,78,14,4,[pink,sea,navy][i%3])+l('M30 87L44 114',5);
  const peg=a=>turn(a,64,64,wood(46,10,16,108),wood(65,10,16,108),e(64,60,16,16,metal,4),e(64,60,6,6,ink));
  return [...patterns.map(sock),peg(-9),peg(5),
    p('M7 48H121L105 110H25Z',tan,5)+repeat(4,i=>l('M'+(33+i*21)+' 61l'+(6-i*4)+' 35',8))+b(5,31,118,21,6,gold),
    b(19,9,90,110,8,paper)+e(64,72,35,35,sea,5)+e(64,72,24,24,water,4)+l('M48 78Q50 52 78 59',6,paper)+e(89,26,7,7,red,3)+l('M29 25H58',5),paw,rays];
}
function shop(){
  const book=c=>b(31,11,66,105,8,c,5)+b(36,40,56,47,3,paper,2)+l('M41 21H87M41 29H87M41 99H87M41 107H87',4,gold)+l('M38 34V93',3,paper);
  const closed=c=>b(11,41,106,46,6,c,5)+p('M32 49H117Q109 64 117 79H32Z',paper,3)+l('M37 59H109M40 70H107',3,tan);
  return [book(navy),book(red),book(leaf),book('#77478b'),closed(navy),closed(red),closed(leaf),
    l('M34 47L18 113M95 47L110 113M30 78H98',14)+l('M34 47L18 113M95 47L110 113M30 78H98',7,tan)+wood(10,20,108,28),
    b(18,20,90,72,5,sea)+e(33,104,10,10,navy)+e(91,104,10,10,navy)+stamp(64,56),
    p('M44 8H85V114L64 90L44 114Z',red)+star(64,37,18),paw,rays];
}
function nursery(){
  const can=p('M83 50L112 25L118 38L94 85Z',hot)+l('M28 93Q-6 78 14 53L28 56M38 52Q35 -1 79 25L86 58',12)+l('M28 93Q-6 78 14 53L28 56M38 52Q35 -1 79 25L86 58',5,tan)
    +b(24,44,70,62,14,'#ce5944')+e(59,46,35,8,tan,4)+l('M35 58V89M31 96H84',4,'#ffc977')+star(59,74,20,gold)+turn(-22,109,31,e(112,31,8,15,tan,4));
  const pot=c=>p('M17 35H111L96 112H32Z',c,5)+p('M24 49H45L54 109H34Z','#ffb09a',0)+b(10,21,108,28,7,c)+e(64,23,52,11,'#78404b',4)+l('M31 68H97M38 90H92',5,paper);
  return [can,turn(9,64,64,can),turn(-6,64,64,can),pot('#bb6984'),pot('#c1684e'),
    p('M62 116Q70 38 18 78Q44 5 64 68Q93 15 117 87Q70 47 62 116',leaf,5)+e(35,84,24,14,mint,4),
    leaves,leaves+flower(65,36,1.1,pink),drop,
    b(56,38,17,82,7,tan)+b(9,14,110,60,8,paper)+l('M22 29H47',4,tan),paw,rays];
}

export function props(n){
  const items=[diner,street,hall,florist,post,laundry,shop,nursery][n]();
  if(items.length!==12)throw Error('Missing tool sprite');
  return [...items,
    e(64,64,54,54,leaf,5)+l('M29 63L54 90L101 37',15,paper),
    e(64,64,54,54,red,5)+l('M40 40L88 88M40 88L88 40',15,paper),
    star(54,53,47,gold)+star(96,96,26)+star(26,102,14,paper),
    rays+e(64,64,30,30,red,4)+star(64,64,26),
  ];
}
