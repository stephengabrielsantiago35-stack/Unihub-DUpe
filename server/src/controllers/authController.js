import User from "../models/User.js";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import crypto from "node:crypto";
import Assignment from "../models/Assignment.js";
import DirectMessage from "../models/DirectMessage.js";
import Event from "../models/Event.js";
import Post from "../models/Post.js";
import Resource from "../models/Resource.js";
import StudyGroup from "../models/StudyGroup.js";
import { isAdminEmail } from "../middleware/auth.js";
const sign=id=>jwt.sign({id},process.env.JWT_SECRET,{expiresIn:"7d"});
const publicUser=user=>({_id:user._id,name:user.name,email:user.email,role:isAdminEmail(user.email)?"admin":(user.role||"student"),isAdmin:isAdminEmail(user.email)||user.role==="admin",university:user.university||"",course:user.course||"",yearOfStudy:user.yearOfStudy||"",avatarUrl:user.avatarUrl||""});
const clientUrl=()=>(process.env.CLIENT_URL||(process.env.RENDER?"https://unihub-dupe.pages.dev":"http://localhost:5173")).split(",")[0].trim();
const serverUrl=()=>process.env.SERVER_PUBLIC_URL||process.env.RENDER_EXTERNAL_URL||`http://localhost:${process.env.PORT||5000}`;
const stateCookie="unihub_oauth_state";
const cookieValue=req=>(req.headers.cookie||"").split(";").map(v=>v.trim()).find(v=>v.startsWith(stateCookie+"="))?.slice(stateCookie.length+1);
const clearState=res=>res.setHeader("Set-Cookie",`${stateCookie}=; HttpOnly; SameSite=Lax; Path=/api/auth; Max-Age=0${process.env.NODE_ENV==="production"?"; Secure":""}`);
const oauthError=(res,message)=>res.redirect(`${clientUrl()}/oauth/callback?error=${encodeURIComponent(message)}`);
const emailCodeHash=code=>crypto.createHmac("sha256",process.env.JWT_SECRET).update(code).digest("hex");
const createEmailCode=()=>crypto.randomInt(0,1000000).toString().padStart(6,"0");
const emailDeliveryConfigured=()=>Boolean(process.env.RESEND_API_KEY&&process.env.EMAIL_FROM);
const sendVerificationEmail=async(email,code)=>{
  if(!emailDeliveryConfigured())throw new Error("Email verification is not configured on the server.");
  const codeCells=[...code].map(digit=>`<td style="width:42px;height:52px;border:1px solid #dbe5f3;border-radius:10px;background:#f6f9ff;color:#172033;font-size:25px;font-weight:700;text-align:center;vertical-align:middle">${digit}</td>`).join("");
  const text=`Welcome to UniHub\n\nUse this code to verify your email address:\n\n${code}\n\nThis code expires in 10 minutes. If you did not try to create a UniHub account, you can ignore this message.`;
  const html=`<!doctype html><html><body style="margin:0;padding:0;background:#f2f5fb;font-family:Arial,Helvetica,sans-serif;color:#172033"><div style="display:none;max-height:0;overflow:hidden;opacity:0">Your UniHub sign-up code is ${code}. It expires in 10 minutes.</div><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f2f5fb;padding:36px 14px"><tr><td align="center"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:520px;background:#ffffff;border:1px solid #e2e8f2;border-radius:18px;overflow:hidden"><tr><td style="padding:26px 32px 20px"><table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr><td style="width:38px;height:38px;border-radius:11px;background:#1769e8;color:#ffffff;text-align:center;vertical-align:middle;font-size:21px;font-weight:700">U</td><td style="padding-left:10px;color:#172033;font-size:21px;font-weight:700">UniHub</td></tr></table><div style="height:1px;background:#edf1f7;margin-top:22px"></div><p style="margin:25px 0 8px;color:#1769e8;font-size:11px;line-height:16px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase">Welcome aboard</p><h1 style="margin:0;color:#172033;font-size:26px;line-height:34px">Verify your email</h1><p style="margin:12px 0 22px;color:#66738a;font-size:15px;line-height:24px">Enter this one-time code to finish setting up your UniHub account.</p><table role="presentation" cellspacing="7" cellpadding="0" border="0" align="center" style="margin:0 auto 22px"><tr>${codeCells}</tr></table><p style="margin:0 0 22px;color:#66738a;text-align:center;font-size:13px;line-height:20px">This code is valid for <strong style="color:#172033">10 minutes</strong>.</p><div style="border-radius:10px;background:#f5f8fd;padding:14px 16px"><p style="margin:0;color:#66738a;font-size:12px;line-height:19px"><strong style="color:#34425a">Didn’t request an account?</strong><br>You can safely ignore this email. No account will be activated without the code.</p></div><p style="margin:24px 0 0;color:#9aa5b6;text-align:center;font-size:11px;line-height:17px">UniHub · Your university community, in one place</p></td></tr></table><p style="margin:16px 0 0;color:#9aa5b6;text-align:center;font-size:11px">This is an automated message; replies are not monitored.</p></td></tr></table></body></html>`;
  const response=await fetch("https://api.resend.com/emails",{method:"POST",signal:AbortSignal.timeout(12000),headers:{Authorization:`Bearer ${process.env.RESEND_API_KEY}`,"Content-Type":"application/json"},body:JSON.stringify({from:process.env.EMAIL_FROM,to:[email],subject:"Your UniHub sign-up code",text,html})});
  if(!response.ok){const detail=await response.text();console.error("Resend email delivery failed:",response.status,detail.slice(0,300));throw new Error("We could not send your verification code. Please try again.");}
};
const verificationError=(res,message,status=400)=>res.status(status).json({message});
export const register=async(req,res)=>{
  const{name,email,password,university,course,yearOfStudy}=req.body||{};
  if(typeof name!=="string"||!name.trim()||typeof email!=="string"||!email.trim()||typeof password!=="string"||!password)return verificationError(res,"Name, email and password are required.");
  if(password.length<6)return verificationError(res,"Password must be at least 6 characters.");
  const normalizedEmail=email.toLowerCase().trim();
  if(!/^[^ \t\r\n@]+@[^ \t\r\n@]+\.[^ \t\r\n@]+$/.test(normalizedEmail))return verificationError(res,"Enter a valid email address.");
  if(!emailDeliveryConfigured())return verificationError(res,"Email verification is not configured yet. Please try again later.",503);
  const existing=await User.findOne({email:normalizedEmail});
  if(existing?.emailVerified)return verificationError(res,"Email already in use.",409);
  const code=createEmailCode();
  try{await sendVerificationEmail(normalizedEmail,code);}catch(error){console.error("Verification email could not be sent:",error.message);return verificationError(res,"We could not send your verification code. Please try again shortly.",502);}
  const values={name:name.trim(),email:normalizedEmail,password,university,course,yearOfStudy,emailVerified:false,emailVerificationCodeHash:emailCodeHash(code),emailVerificationExpiresAt:new Date(Date.now()+10*60*1000),emailVerificationAttempts:0,emailVerificationSentAt:new Date()};
  if(existing){Object.assign(existing,values);await existing.save();}
  else await User.create(values);
  res.status(202).json({email:normalizedEmail,message:"We sent a 6-digit verification code to your email. It expires in 10 minutes."});
};
export const verifyEmail=async(req,res)=>{
  const email=typeof req.body?.email==="string"?req.body.email.toLowerCase().trim():"";
  const code=typeof req.body?.code==="string"?req.body.code.trim():"";
  if(!email||! /^[0-9]{6}$/.test(code))return verificationError(res,"Enter the 6-digit code sent to your email.");
  const user=await User.findOne({email});
  if(!user||user.emailVerified)return verificationError(res,"That code is invalid or expired.");
  if(user.emailVerificationAttempts>=5)return verificationError(res,"Too many incorrect codes. Request a new code.",429);
  const expected=Buffer.from(user.emailVerificationCodeHash||"","hex");
  const actual=Buffer.from(emailCodeHash(code),"hex");
  const matches=expected.length===actual.length&&crypto.timingSafeEqual(expected,actual);
  if(!matches||!user.emailVerificationExpiresAt||user.emailVerificationExpiresAt.getTime()<Date.now()){
    user.emailVerificationAttempts+=1;await user.save();
    return verificationError(res,"That code is invalid or expired.");
  }
  user.emailVerified=true;user.emailVerificationCodeHash="";user.emailVerificationExpiresAt=null;user.emailVerificationAttempts=0;user.emailVerificationSentAt=null;await user.save();
  res.json({...publicUser(user),token:sign(user._id)});
};
export const resendEmailCode=async(req,res)=>{
  const email=typeof req.body?.email==="string"?req.body.email.toLowerCase().trim():"";
  if(!email)return verificationError(res,"Enter your email address.");
  if(!emailDeliveryConfigured())return verificationError(res,"Email verification is not configured yet. Please try again later.",503);
  const user=await User.findOne({email});
  if(!user||user.emailVerified)return res.json({message:"If the account needs verification, a new code has been sent."});
  if(user.emailVerificationSentAt&&Date.now()-user.emailVerificationSentAt.getTime()<60000)return verificationError(res,"Please wait a minute before requesting another code.",429);
  const code=createEmailCode();try{await sendVerificationEmail(email,code);}catch(error){console.error("Verification email could not be resent:",error.message);return verificationError(res,"We could not send your verification code. Please try again shortly.",502);}
  user.emailVerificationCodeHash=emailCodeHash(code);user.emailVerificationExpiresAt=new Date(Date.now()+10*60*1000);user.emailVerificationAttempts=0;user.emailVerificationSentAt=new Date();await user.save();
  res.json({message:"A new verification code has been sent."});
};
export const login=async(req,res)=>{try{const{email,password}=req.body||{};const user=await User.findOne({email:email?.toLowerCase().trim()});if(!user||!(await user.matchPassword(password||"")))return res.status(401).json({message:"Invalid credentials."});if(!user.emailVerified)return res.status(403).json({message:"Verify your email before signing in. Return to registration to request a new code."});res.json({...publicUser(user),token:sign(user._id)})}catch(e){res.status(500).json({message:e.message})}};
export const me=async(req,res)=>{const u=await User.findById(req.user.id).select("-password");if(!u)return res.status(404).json({message:"Account not found."});res.json(publicUser(u))};
export const startOAuth=provider=>(req,res)=>{const config=provider==="google"?{id:process.env.GOOGLE_CLIENT_ID,scope:"openid email profile",url:"https://accounts.google.com/o/oauth2/v2/auth"}:{id:process.env.MICROSOFT_CLIENT_ID,scope:"openid profile email User.Read",url:"https://login.microsoftonline.com/common/oauth2/v2.0/authorize"};if(!config.id||!process.env.JWT_SECRET)return oauthError(res,`${provider} sign-in is not configured on the server.`);const state=jwt.sign({provider,nonce:crypto.randomUUID()},process.env.JWT_SECRET,{expiresIn:"10m"});res.setHeader("Set-Cookie",`${stateCookie}=${state}; HttpOnly; SameSite=Lax; Path=/api/auth; Max-Age=600${process.env.NODE_ENV==="production"?"; Secure":""}`);const callback=`${serverUrl()}/api/auth/${provider}/callback`;const url=new URL(config.url);url.search=new URLSearchParams({client_id:config.id,redirect_uri:callback,response_type:"code",scope:config.scope,state,prompt:"select_account"}).toString();res.redirect(url.toString())};
export const updateProfile=async(req,res)=>{try{const{name,university="",course="",yearOfStudy=""}=req.body;if(!name?.trim())return res.status(400).json({message:"Name is required."});const user=await User.findByIdAndUpdate(req.user.id,{name:name.trim(),university,course,yearOfStudy},{new:true,runValidators:true}).select("-password");if(!user)return res.status(404).json({message:"Account not found."});res.json(publicUser(user))}catch(e){res.status(500).json({message:e.message})}};
export const deleteAccount=async(req,res)=>{
  if(req.user.role==="admin")return res.status(403).json({message:"Admin accounts cannot be deleted from account settings."});
  if(req.body?.confirmation!=="DELETE")return res.status(400).json({message:'Type DELETE to confirm account removal.'});
  const accountId=new mongoose.Types.ObjectId(req.user.id);
  const session=await mongoose.startSession();
  try{
    await session.withTransaction(async()=>{
      const groups=await StudyGroup.find({$or:[{owner:accountId},{members:accountId}]}).session(session);
      for(const group of groups){
        const remainingMembers=group.members.filter(member=>member.toString()!==accountId.toString());
        if(group.owner.toString()===accountId.toString()){
          if(remainingMembers.length===0){await StudyGroup.deleteOne({_id:group._id}).session(session);continue;}
          group.owner=remainingMembers[0];
          if(group.meeting?.host?.toString()===accountId.toString())group.meeting.host=remainingMembers[0];
          for(const planned of group.sessions){if(planned.createdBy?.toString()===accountId.toString())planned.createdBy=remainingMembers[0];}
        }
        group.members=remainingMembers;
        await group.save({session});
      }
      await Assignment.deleteMany({owner:accountId}).session(session);
      await DirectMessage.deleteMany({$or:[{sender:accountId},{recipient:accountId}]}).session(session);
      await Event.deleteMany({createdBy:accountId}).session(session);
      await Event.updateMany({attendees:accountId},{$pull:{attendees:accountId}}).session(session);
      await Post.deleteMany({author:accountId}).session(session);
      await Post.updateMany({likes:accountId},{$pull:{likes:accountId}}).session(session);
      await Post.updateMany({"replies.author":accountId},{$pull:{replies:{author:accountId}}}).session(session);
      await Resource.deleteMany({uploadedBy:accountId}).session(session);
      await User.deleteOne({_id:accountId}).session(session);
    });
  }finally{await session.endSession();}
  req.app.get("io")?.in(`user:${accountId.toString()}`).disconnectSockets(true);
  res.json({message:"Your account and associated personal data have been deleted."});
};
export const finishOAuth=provider=>(req,res)=>{(async()=>{const state=req.query.state,cookie=cookieValue(req);clearState(res);if(!state||!cookie||state!==cookie)throw new Error("Sign-in session expired. Please try again.");const payload=jwt.verify(state,process.env.JWT_SECRET);if(payload.provider!==provider)throw new Error("Invalid sign-in provider.");const code=req.query.code;if(!code)throw new Error("The identity provider did not return an authorization code.");let profile={};if(provider==="google"){const body=new URLSearchParams({code,client_id:process.env.GOOGLE_CLIENT_ID,client_secret:process.env.GOOGLE_CLIENT_SECRET,redirect_uri:`${serverUrl()}/api/auth/google/callback`,grant_type:"authorization_code"});const tokenResponse=await fetch("https://oauth2.googleapis.com/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body});const tokens=await tokenResponse.json();if(!tokenResponse.ok)throw new Error("Google could not complete sign-in.");const response=await fetch("https://openidconnect.googleapis.com/v1/userinfo",{headers:{Authorization:`Bearer ${tokens.access_token}`}});profile=await response.json();if(!response.ok||!profile.email||!profile.email_verified)throw new Error("Google did not provide a verified email address.");}else{const body=new URLSearchParams({client_id:process.env.MICROSOFT_CLIENT_ID,client_secret:process.env.MICROSOFT_CLIENT_SECRET,code,redirect_uri:`${serverUrl()}/api/auth/microsoft/callback`,grant_type:"authorization_code",scope:"openid profile email User.Read"});const tokenResponse=await fetch("https://login.microsoftonline.com/common/oauth2/v2.0/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body});const tokens=await tokenResponse.json();if(!tokenResponse.ok)throw new Error("Microsoft could not complete sign-in.");const response=await fetch("https://graph.microsoft.com/v1.0/me?$select=displayName,mail,userPrincipalName",{headers:{Authorization:`Bearer ${tokens.access_token}`}});profile=await response.json();if(!response.ok||!(profile.mail||profile.userPrincipalName))throw new Error("Microsoft did not provide an email address.");const photoResponse=await fetch("https://graph.microsoft.com/v1.0/me/photo/$value",{headers:{Authorization:`Bearer ${tokens.access_token}`}});if(photoResponse.ok){const imageBuffer=Buffer.from(await photoResponse.arrayBuffer());const contentType=photoResponse.headers.get("content-type")||"image/jpeg";profile.picture=`data:${contentType};base64,${imageBuffer.toString("base64")}`;}}const email=(profile.email||profile.mail||profile.userPrincipalName).toLowerCase();let user=await User.findOne({email});if(!user){user=await User.create({name:profile.name||profile.displayName||email.split("@")[0],email,password:crypto.randomBytes(32).toString("hex"),avatarUrl:profile.picture||""})}else if(profile.picture&&user.avatarUrl!==profile.picture){user.avatarUrl=profile.picture;await user.save()}res.redirect(`${clientUrl()}/oauth/callback?token=${encodeURIComponent(sign(user._id))}`)})().catch(error=>oauthError(res,error.message||"Sign-in failed. Please try again."))};
