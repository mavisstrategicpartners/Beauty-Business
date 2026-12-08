'use strict';
/* Time-based one-time passwords (RFC 6238, the standard used by Google Authenticator, Microsoft Authenticator, Authy, 1Password...). */
const crypto=require('node:crypto');
const A='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function b32(buf){let bits=0,v=0,out='';for(const b of buf){v=(v<<8)|b;bits+=8;while(bits>=5){out+=A[(v>>>(bits-5))&31];bits-=5}}if(bits>0)out+=A[(v<<(5-bits))&31];return out}
function unb32(s){let bits=0,v=0;const out=[];for(const ch of String(s).toUpperCase().replace(/[^A-Z2-7]/g,'')){v=(v<<5)|A.indexOf(ch);bits+=5;if(bits>=8){out.push((v>>>(bits-8))&255);bits-=8}}return Buffer.from(out)}
const newSecret=()=>b32(crypto.randomBytes(20));
function hotp(key,counter){const b=Buffer.alloc(8);b.writeBigUInt64BE(BigInt(counter));const h=crypto.createHmac('sha1',key).update(b).digest();const o=h[19]&15;
  return String(((h[o]&127)<<24|(h[o+1]<<16)|(h[o+2]<<8)|h[o+3])%1e6).padStart(6,'0')}
const stepOf=(t=Date.now())=>Math.floor(t/30000);
/* returns the matched 30-second step (so the same code cannot be used twice), or null. One step either side allows for clock drift. */
function verify(secretB32,code,lastStep=0,now=Date.now()){
  const c=String(code||'').replace(/\s/g,'');if(!/^\d{6}$/.test(c))return null;const key=unb32(secretB32);let hit=null;
  for(const d of [-1,0,1]){const s=stepOf(now)+d;const want=Buffer.from(hotp(key,s));if(crypto.timingSafeEqual(want,Buffer.from(c))&&s>lastStep&&(hit===null||s>hit))hit=s}
  return hit;
}
const uri=(secret,email,issuer='BeautyBusiness')=>`otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(email)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
const hashCode=(c)=>crypto.createHash('sha256').update(String(c).toLowerCase().replace(/[^a-z0-9]/g,'')).digest('hex');
function recoveryCodes(n=10){const codes=[];for(let i=0;i<n;i++){const r=b32(crypto.randomBytes(7)).toLowerCase().slice(0,10);codes.push(r.slice(0,5)+'-'+r.slice(5))}return codes}
module.exports={newSecret,verify,uri,hashCode,recoveryCodes,hotp,unb32,stepOf};
