import {createRemoteJWKSet,jwtVerify} from 'npm:jose@6.1.3';
const keys=createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));
const origins=new Set(['https://l-g-abbas-17.github.io','https://routine-os-abbas17.onrender.com']);
const audience='127668784130-m4fon2nf1k56o6t2t1vqgtmam5ql0fgu.apps.googleusercontent.com';
async function identity(token:string){
 // The new Google button returns an ID token. Keep 4.1 clients working during rollout.
 if(token.startsWith('eyJ')&&token.split('.').length===3){
  const {payload}=await jwtVerify(token,keys,{issuer:['https://accounts.google.com','accounts.google.com'],audience,algorithms:['RS256'],requiredClaims:['sub','iat','exp','email','email_verified'],maxTokenAge:600,clockTolerance:15});
  if(payload.azp&&payload.azp!==audience)return null;
  return payload
 }
 const auth={Authorization:'Bearer '+token};
 const ti=await fetch('https://oauth2.googleapis.com/tokeninfo',{method:'POST',headers:{...auth,'Content-Type':'application/x-www-form-urlencoded'},redirect:'error',signal:AbortSignal.timeout(9000)});
 if(!ti.ok)return null;
 const info=await ti.json();
 if((info.aud??info.audience)!==audience||(info.azp??info.issued_to??audience)!==audience||!(Number(info.expires_in)>0))return null;
 const who=await fetch('https://openidconnect.googleapis.com/v1/userinfo',{headers:auth,redirect:'error',signal:AbortSignal.timeout(9000)});
 if(!who.ok)return null;
 const user=await who.json();
 return (info.sub??info.user_id)===user.sub?user:null
}
Deno.serve(async req=>{
 const origin=req.headers.get('origin');
 if(!origin||!origins.has(origin))return Response.json({error:'origin'},{status:403,headers:{'Vary':'Origin','Cache-Control':'no-store'}});
 const cors={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'apikey,content-type','Access-Control-Allow-Methods':'OPTIONS, POST','Cache-Control':'no-store','Vary':'Origin'};
 const fail=(error:string,status=401)=>Response.json({error},{status,headers:cors});
 if(req.method==='OPTIONS')return new Response(null,{headers:cors});
 if(req.method!=='POST'||!req.headers.get('content-type')?.startsWith('application/json')||Number(req.headers.get('content-length'))>8192)return fail('request',400);
 let stage='google';
 try{
  const {token}=await req.json();
  if(typeof token!=='string'||!/^[a-zA-Z0-9._~+\/=-]{20,6000}$/.test(token))return fail(stage);
  const user=await identity(token);
  if(!user||typeof user.sub!=='string'||!/^\d{1,255}$/.test(user.sub))return fail(stage);
  const accountEmail=String(user.email||'').trim().toLowerCase();
  if(user.email_verified!==true||!accountEmail.includes('@'))return fail('unverified');
  const url=Deno.env.get('SUPABASE_URL'),secret=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if(!secret||!url)return fail('config',503);
  const headers={apikey:secret,Authorization:'Bearer '+secret,'Content-Type':'application/json'};
  let email=accountEmail;
  // Only Gmail can be matched to the existing password accounts by address.
  if(!/^[a-z0-9._+-]+@gmail\.com$/.test(email)){
   stage='identity';
   const endpoint=url+'/rest/v1/ros_google_alias';
   const added=await fetch(endpoint,{method:'POST',headers:{...headers,Prefer:'resolution=ignore-duplicates,return=minimal'},body:JSON.stringify({google_sub:user.sub}),redirect:'error'});
   if(!added.ok)return fail(stage,502);
   const alias=await fetch(endpoint+'?select=alias_id&google_sub=eq.'+user.sub,{headers,redirect:'error'});
   if(!alias.ok)return fail(stage,502);
   const id=(await alias.json())[0]?.alias_id;
   if(!id)return fail(stage,502);
   email='google-'+id+'@accounts.routine.invalid'
  }
  stage='account';
  const link=await fetch(url+'/auth/v1/admin/generate_link',{method:'POST',headers,body:JSON.stringify({type:'magiclink',email}),redirect:'error'});
  if(!link.ok)return fail(link.status===429?'limit':stage,502);
  const data=await link.json();
  if(!data.hashed_token||!data.id||data.email?.toLowerCase()!==email)return fail(stage,502);
  stage='session';
  const verified=await fetch(url+'/auth/v1/verify',{method:'POST',headers,body:JSON.stringify({type:'email',token_hash:data.hashed_token}),redirect:'error'});
  if(!verified.ok)return fail(verified.status===429?'limit':stage,502);
  const session=await verified.json();
  if(session.user?.id!==data.id||session.user.email.toLowerCase()!==email||!session.access_token||!session.refresh_token)return fail(stage);
  const name=typeof user.name==='string'?user.name.trim().slice(0,120):'';
  const photo=typeof user.picture==='string'&&/^https:\/\/lh\d+\.googleusercontent\.com\//.test(user.picture)?user.picture:'';
  return Response.json({access_token:session.access_token,refresh_token:session.refresh_token,expires_in:session.expires_in,user:{id:data.id,email},googleSub:user.sub,profile:{email:accountEmail,name,photo}},{headers:cors});
 }catch{return fail(stage,stage==='google'?401:503)}
});
