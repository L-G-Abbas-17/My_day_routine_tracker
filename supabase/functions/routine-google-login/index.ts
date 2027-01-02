// Only Google verifies the bearer. Never accept an email or user ID from a client.
const origin='https://l-g-abbas-17.github.io';
const audience='127668784130-m4fon2nf1k56o6t2t1vqgtmam5ql0fgu.apps.googleusercontent.com';
const cors={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'apikey,content-type','Access-Control-Allow-Methods':'OPTIONS, POST','Cache-Control':'no-store','Vary':'Origin'};
Deno.serve(async req=>{
 const fail=(status=401)=>Response.json({error:'Google verification unavailable'},{status,headers:cors});
 if(req.headers.get('origin')!==origin)return fail(403);
 if(req.method==='OPTIONS')return new Response(null,{headers:cors});
 if(req.method!=='POST'||!req.headers.get('content-type')?.startsWith('application/json')||Number(req.headers.get('content-length'))>8192)return fail(400);
 try{
  const {token}=await req.json();
  if(typeof token!=='string'||!/^[a-zA-Z0-9._~+\/=-]{20,6000}$/.test(token))return fail();
  const auth={Authorization:'Bearer '+token};
  const ti=await fetch('https://oauth2.googleapis.com/tokeninfo',{method:'POST',headers:{...auth,'Content-Type':'application/x-www-form-urlencoded'},redirect:'error',signal:AbortSignal.timeout(9000)});
  if(!ti.ok)return fail();
  const info=await ti.json();
  if((info.aud??info.audience)!==audience||(info.azp??info.issued_to??audience)!==audience||!(Number(info.expires_in)>0))return fail();
  const who=await fetch('https://openidconnect.googleapis.com/v1/userinfo',{headers:auth,redirect:'error',signal:AbortSignal.timeout(9000)});
  if(!who.ok)return fail();
  const user=await who.json(),email=String(user.email||'').toLowerCase();
  if(!user.sub||user.email_verified!==true||(info.sub??info.user_id)!==user.sub||!/^[-a-z0-9._+]+@gmail\.com$/.test(email))return fail();
  const base=Deno.env.get('SUPABASE_URL')+'/auth/v1/',secret=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if(!secret)return fail(503);
  const headers={apikey:secret,Authorization:'Bearer '+secret,'Content-Type':'application/json'};
  const link=await fetch(base+'admin/generate_link',{method:'POST',headers,body:JSON.stringify({type:'magiclink',email}),redirect:'error'});
  if(!link.ok)return fail(502);
  const data=await link.json();
  if(!data.hashed_token||!data.id||data.email?.toLowerCase()!==email)return fail(502);
  const verified=await fetch(base+'verify',{method:'POST',headers,body:JSON.stringify({type:'email',token_hash:data.hashed_token}),redirect:'error'});
  if(!verified.ok)return fail(502);
  const session=await verified.json();
  if(session.user?.id!==data.id||session.user.email.toLowerCase()!==email||!session.access_token||!session.refresh_token)return fail();
  return Response.json({access_token:session.access_token,refresh_token:session.refresh_token,expires_in:session.expires_in,user:{id:data.id,email},googleSub:user.sub},{headers:cors});
 }catch{return fail(503)}
});
