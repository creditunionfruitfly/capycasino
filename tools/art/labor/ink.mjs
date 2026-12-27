// Coordinates in print pixels. All shapes are original, with no external fonts or references.
export const ink='#3b2132',paper='#fff1ce',red='#db433d',gold='#ffbf3f',leaf='#58ad63',sea='#229497',navy='#285583';
export const path=(d,fill=ink,width=4,stroke=ink)=>'<path d="'+d+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+width+'"/>';
export const line=(d,width=3,stroke=ink)=>path(d,'none',width,stroke);
export const oval=(x,y,w,h,fill=ink,width=0,stroke=ink)=>'<ellipse cx="'+x+'" cy="'+y+'" rx="'+w+'" ry="'+h+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+width+'"/>';
export const rect=(x,y,w,h,r,fill,width=4,stroke=ink)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+width+'"/>';
export const group=(transform,...parts)=>'<g transform="'+transform+'">'+parts.join('')+'</g>';
export const at=(x,y,...parts)=>group('translate('+x+' '+y+')',...parts);
export const rotate=(a,x,y,...parts)=>group('rotate('+a+' '+x+' '+y+')',...parts);
export const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
export const use=id=>'<use href="#'+id+'"/>';
export const piece=(id,...parts)=>'<g id="'+id+'">'+parts.join('')+'</g>';
export const star=(x,y,r,color=paper)=>at(x,y,group('scale('+r+')',path('M0 -1Q.1 -.1 .76 0Q.1 .08 0 1Q-.1 .08 -.76 0Q-.1 -.1 0 -1',color,0)));
export function flower(x,y,size=1,color=red){
  return at(x,y,group('scale('+size+')',repeat(7,i=>rotate(i*360/7,0,0,oval(0,-14,8,14,color,2))),oval(0,0,10,10,gold,2),oval(-2,-3,4,2,paper)));
}
