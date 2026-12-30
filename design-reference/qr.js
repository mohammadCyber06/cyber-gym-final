/* QR Model 2, version 5-L, byte mode (106-byte payload capacity), mask 0.
   Reed-Solomon error correction; rendered with mandatory 4-module quiet zone. */
(function(root){
function encode(value){
const input=new TextEncoder().encode(value);if(input.length>106)throw Error('QR URL is too long. Use a shorter deployed base URL (106 bytes maximum).');
const bits=[];const push=(n,k)=>{for(let i=k-1;i>=0;i--)bits.push((n>>>i)&1)};
push(4,4);push(input.length,8);for(const b of input)push(b,8);push(0,Math.min(4,864-bits.length));while(bits.length%8)bits.push(0);
const data=[];for(let i=0;i<bits.length;i+=8)data.push(bits.slice(i,i+8).reduce((a,b)=>a*2+b,0));for(let i=0;data.length<108;i++)data.push(i%2?17:236);
function mul(a,b){let r=0;while(b){if(b&1)r^=a;b>>=1;a<<=1;if(a&256)a^=285}return r}
let g=[1],factor=1;for(let i=0;i<26;i++){let next=Array(g.length+1).fill(0);for(let j=0;j<g.length;j++){next[j]^=g[j];next[j+1]^=mul(g[j],factor)}g=next;factor=mul(factor,2)}
let rem=[...data,...Array(26).fill(0)];for(let i=0;i<data.length;i++){let f=rem[i];for(let j=0;j<g.length;j++)rem[i+j]^=mul(g[j],f)}const all=[...data,...rem.slice(-26)];
const N=37,M=Array.from({length:N},()=>Array(N).fill(null));
const set=(x,y,b)=>{if(x>=0&&y>=0&&x<N&&y<N)M[y][x]=!!b};
function finder(cx,cy){for(let dy=-4;dy<=4;dy++)for(let dx=-4;dx<=4;dx++){let d=Math.max(Math.abs(dx),Math.abs(dy));set(cx+dx,cy+dy,d!==2&&d!==4)}}
finder(3,3);finder(N-4,3);finder(3,N-4);
for(let i=8;i<N-8;i++){set(i,6,i%2===0);set(6,i,i%2===0)}
for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)set(30+dx,30+dy,Math.max(Math.abs(dx),Math.abs(dy))!==1);
const format=0x77c4,bit=i=>(format>>>i)&1; // L, mask 0
for(let i=0;i<=5;i++)set(8,i,bit(i));set(8,7,bit(6));set(8,8,bit(7));set(7,8,bit(8));for(let i=9;i<15;i++)set(14-i,8,bit(i));
for(let i=0;i<8;i++)set(N-1-i,8,bit(i));for(let i=8;i<15;i++)set(8,N-15+i,bit(i));set(8,N-8,1);
let idx=0,up=true;for(let right=N-1;right>=1;right-=2){if(right===6)right--;for(let k=0;k<N;k++){let y=up?N-1-k:k;for(let j=0;j<2;j++){let x=right-j;if(M[y][x]!==null)continue;let val=idx<all.length*8?((all[idx>>3]>>>(7-(idx&7)))&1):0;idx++;set(x,y,val^((x+y)%2===0))}}up=!up}
return M;
}
function render(canvas,value){const m=encode(value),scale=6,quiet=4,n=m.length;canvas.width=canvas.height=(n+quiet*2)*scale;const c=canvas.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,canvas.width,canvas.height);c.fillStyle='#000';m.forEach((row,y)=>row.forEach((dark,x)=>{if(dark)c.fillRect((x+quiet)*scale,(y+quiet)*scale,scale,scale)}))}
if(typeof module!=='undefined')module.exports={encode};else root.GymQR={encode,render};
})(globalThis);
