import User from "../models/User.js";
import jwt from "jsonwebtoken";
import crypto from "node:crypto";
const sign = id => jwt.sign({id},process.env.JWT_SECRET,{expiresIn:"7d"});
const publicUser = user => ({_id:user._id,name:user.name,email:user.email,university:user.university||"",course:user.course||""});
const clientUrl=()=>process.env.CLIENT_URL||"http://localhost:5173";
const serverUrl=()=>process.env.SERVER_PUBLIC_URL||`http://localhost:${process.env.PORT||5000}`;
const stateCookie="unihub_oauth_state";
const cookieValue=req=>(req.headers.cookie||"").split(";").map(v=>v.trim()).find(v=>v.startsWith(stateCookie+"="))?.slice(stateCookie.length+1);
const clearState=res=>res.setHeader("Set-Cookie",`${stateCookie}=; HttpOnly; SameSite=Lax; Path=/api/auth; Max-Age=0${process.env.NODE_ENV==="production"?"; Secure":""}`);
const oauthError=(res,message)=>res.redirect(`${clientUrl()}/oauth/callback?error=${encodeURIComponent(message)}`);
export const register = async (req,res)=>{
 try{const{name,email,password,university,course}=req.body;if(!name?.trim()||!email?.trim()||!password)return res.status(400).json({message:"Name, email and password are required."});if(password.length<6)return res.status(400).json({message:"Password must be at least 6 characters."});if(await User.findOne({email:email.toLowerCase().trim()}))return res.status(400).json({message:"Email already in use."});const user=await User.create({name:name.trim(),email:email.toLowerCase().trim(),password,university,course});res.status(201).json({...publicUser(user),token:sign(user._id)})}catch(e){res.status(500).json({message:e.message})}
};
export const login=async(req,res)=>{
 try{const{email,password}=req.body;const user=await User.findOne({email:email?.toLowerCase().trim()});if(!user||!(await user.matchPassword(password||"")))return res.status(401).json({message:"Invalid credentials."});res.json({...publicUser(user),token:sign(user._id)})}catch(e){res.status(500).json({message:e.message})}
};
export const me=async(req,res)=>{const u=await User.findById(req.user.id).select("-password");if(!u)return res.status(404).json({message:"Account not found."});res.json(publicUser(u))};
export const startOAuth=(provider)=>(req,res)=>{
 const config=provider==="google"?{id:process.env.GOOGLE_CLIENT_ID,scope:"openid email profile",url:"https://accounts.google.com/o/oauth2/v2/auth"}:{id:process.env.MICROSOFT_CLIENT_ID,scope:"openid profile email User.Read",url:"https://login.microsoftonline.com/common/oauth2/v2.0/authorize"};
 if(!config.id||!process.env.JWT_SECRET)return oauthError(res,`${provider} sign-in is not configured on the server.`);
 const state=jwt.sign({provider,nonce:crypto.randomUUID()},process.env.JWT_SECRET,{expiresIn:"10m"});
 res.setHeader("Set-Cookie",`${stateCookie}=${state}; HttpOnly; SameSite=Lax; Path=/api/auth; Max-Age=600${process.env.NODE_ENV==="production"?"; Secure":""}`);
 const callback=`${serverUrl()}/api/auth/${provider}/callback`;
 const url=new URL(config.url);url.search=new URLSearchParams({client_id:config.id,redirect_uri:callback,response_type:"code",scope:config.scope,state,prompt:"select_account"}).toString();res.redirect(url.toString());
};
export const updateProfile=async(req,res)=>{try{const{name,university="",course=""}=req.body;if(!name?.trim())return res.status(400).json({message:"Name is required."});const user=await User.findByIdAndUpdate(req.user.id,{name:name.trim(),university,course},{new:true,runValidators:true}).select("-password");if(!user)return res.status(404).json({message:"Account not found."});res.json(publicUser(user))}catch(e){res.status(500).json({message:e.message})}};
export const finishOAuth=(provider)=>(req,res)=>{
 (async()=>{
  const state=req.query.state,cookie=cookieValue(req);clearState(res);
  if(!state||!cookie||state!==cookie)throw new Error("Sign-in session expired. Please try again.");
  const payload=jwt.verify(state,process.env.JWT_SECRET);if(payload.provider!==provider)throw new Error("Invalid sign-in provider.");
  const code=req.query.code;if(!code)throw new Error("The identity provider did not return an authorization code.");
  let profile;
  if(provider==="google"){
   const body=new URLSearchParams({code,client_id:process.env.GOOGLE_CLIENT_ID,client_secret:process.env.GOOGLE_CLIENT_SECRET,redirect_uri:`${serverUrl()}/api/auth/google/callback`,grant_type:"authorization_code"});
   const tokenResponse=await fetch("https://oauth2.googleapis.com/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body});
   const tokens=await tokenResponse.json();if(!tokenResponse.ok)throw new Error("Google could not complete sign-in.");
   const response=await fetch("https://openidconnect.googleapis.com/v1/userinfo",{headers:{Authorization:`Bearer ${tokens.access_token}`}});profile=await response.json();
   if(!response.ok||!profile.email||!profile.email_verified)throw new Error("Google did not provide a verified email address.");
  }else{
   const body=new URLSearchParams({client_id:process.env.MICROSOFT_CLIENT_ID,client_secret:process.env.MICROSOFT_CLIENT_SECRET,code,redirect_uri:`${serverUrl()}/api/auth/microsoft/callback`,grant_type:"authorization_code",scope:"openid profile email User.Read"});
   const tokenResponse=await fetch("https://login.microsoftonline.com/common/oauth2/v2.0/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body});
   const tokens=await tokenResponse.json();if(!tokenResponse.ok)throw new Error("Microsoft could not complete sign-in.");
   const response=await fetch("https://graph.microsoft.com/v1.0/me?$select=displayName,mail,userPrincipalName",{headers:{Authorization:`Bearer ${tokens.access_token}`}});profile=await response.json();
   if(!response.ok||!(profile.mail||profile.userPrincipalName))throw new Error("Microsoft did not provide an email address.");
  }
  const email=(profile.email||profile.mail||profile.userPrincipalName).toLowerCase();
  let user=await User.findOne({email});
  if(!user){user=await User.create({name:profile.name||profile.displayName||email.split("@")[0],email,password:crypto.randomBytes(32).toString("hex")})}
  res.redirect(`${clientUrl()}/oauth/callback?token=${encodeURIComponent(sign(user._id))}`);
 })().catch(error=>oauthError(res,error.message||"Sign-in failed. Please try again."));
};