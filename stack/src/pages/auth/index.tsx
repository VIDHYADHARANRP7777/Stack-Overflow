import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/lib/AuthContext";
import Link from "next/link";
import { useRouter } from "next/router";
import React, { useState } from "react";
import { toast } from "react-toastify";

const LoginPage = () => {
  const router = useRouter();
  const { Login, loading } = useAuth();
  const [form, setform] = useState({ email: "", password: "" });

  const handleChange = (e: any) => setform({ ...form, [e.target.id]: e.target.value });

  const handlesubmit = async (e: any) => {
    e.preventDefault();
    if (!form.email || !form.password) { toast.error("All fields are required"); return; }
    try { await Login(form); router.push("/"); } catch (error) { console.log(error); }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-6">
          <Link href="/" className="flex items-center justify-center mb-4">
            <div className="w-8 h-8 bg-orange-500 rounded mr-2 flex items-center justify-center">
              <div className="w-5 h-5 bg-white rounded-sm flex items-center justify-center">
                <div className="w-3 h-3 bg-orange-500 rounded-sm" />
              </div>
            </div>
            <span className="text-xl font-bold text-gray-800">stack<span className="font-normal">overflow</span></span>
          </Link>
        </div>
        <form onSubmit={handlesubmit}>
          <Card>
            <CardHeader className="space-y-1 text-center">
              <CardTitle className="text-2xl">Log in to your account</CardTitle>
              <CardDescription>Enter your email and password to access Stack Overflow</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" placeholder="m@example.com" onChange={handleChange} value={form.email} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <Input id="password" type="password" onChange={handleChange} value={form.password} />
              </div>
              <Button type="submit" className="w-full bg-blue-600 hover:bg-blue-700">
                {loading ? "Loading..." : "Log in"}
              </Button>
              <div className="text-center text-sm">
                <Link href="/forgot-password" className="text-blue-600 hover:underline">Forgot your password?</Link>
              </div>
              <div className="text-center text-sm">
                Don&apos;t have an account?{" "}
                <Link href="/signup" className="text-blue-600 hover:underline">Sign up</Link>
              </div>
            </CardContent>
          </Card>
        </form>
      </div>
    </div>
  );
};

export default LoginPage;
