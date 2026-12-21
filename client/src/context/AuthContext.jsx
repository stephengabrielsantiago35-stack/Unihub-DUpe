import React,{createContext,useState,useEffect}from"react";import api from"../api/axios.js";
export const AuthContext=createContext();
export function AuthProvider({children}){const[user,setUser]=useState(null),[loading,setLoading]=useState(true);
useEffect(()=>{const token=localStorage.getItem("token");if(token)api.get("/auth/me").then(r=>setUser(r.data)).catch(()=>localStorage.removeItem("token")).finally(()=>setLoading(false));else setLoading(false)},[]);
const login=async(email,password)=>{const{data}=await api.post("/auth/login",{email,password});localStorage.setItem("token",data.token);setUser(data)};
const register=async payload=>(await api.post("/auth/register",payload)).data;
const verifyEmail=async(email,code)=>{const{data}=await api.post("/auth/verify-email",{email,code});localStorage.setItem("token",data.token);setUser(data)};
const resendEmailCode=async email=>(await api.post("/auth/resend-email-code",{email})).data;
const completeOAuth=async token=>{localStorage.setItem("token",token);try{const{data}=await api.get("/auth/me");setUser(data)}catch(e){localStorage.removeItem("token");throw e}};
const updateProfile=async payload=>{const{data}=await api.put("/auth/me",payload);setUser(data)};
const deleteAccount=async()=>{await api.delete("/auth/me",{data:{confirmation:"DELETE"}});localStorage.removeItem("token");setUser(null)};
const logout=()=>{localStorage.removeItem("token");setUser(null)};
return <AuthContext.Provider value={{user,loading,login,register,verifyEmail,resendEmailCode,completeOAuth,updateProfile,deleteAccount,logout}}>{children}</AuthContext.Provider>}
