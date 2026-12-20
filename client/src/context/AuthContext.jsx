import React,{createContext,useState,useEffect}from"react";import api from"../api/axios.js";
export const AuthContext=createContext();
export function AuthProvider({children}){const[user,setUser]=useState(null),[loading,setLoading]=useState(true);
useEffect(()=>{const token=localStorage.getItem("token");if(token)api.get("/auth/me").then(r=>setUser(r.data)).catch(()=>localStorage.removeItem("token")).finally(()=>setLoading(false));else setLoading(false)},[]);
const login=async(email,password)=>{const{data}=await api.post("/auth/login",{email,password});localStorage.setItem("token",data.token);setUser(data)};
const register=async payload=>{const{data}=await api.post("/auth/register",payload);localStorage.setItem("token",data.token);setUser(data)};
const completeOAuth=async token=>{localStorage.setItem("token",token);try{const{data}=await api.get("/auth/me");setUser(data)}catch(e){localStorage.removeItem("token");throw e}};
const updateProfile=async payload=>{const{data}=await api.put("/auth/me",payload);setUser(data)};
const logout=()=>{localStorage.removeItem("token");setUser(null)};
return <AuthContext.Provider value={{user,loading,login,register,completeOAuth,updateProfile,logout}}>{children}</AuthContext.Provider>}
