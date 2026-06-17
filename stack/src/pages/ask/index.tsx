import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import Mainlayout from "@/layout/Mainlayout";
import { useAuth } from "@/lib/AuthContext";
import axiosInstance from "@/lib/axiosinstance";
import { Plus, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/router";
import React, { useEffect, useState } from "react";
import { toast } from "react-toastify";

const PLAN_LIMITS: Record<string, string> = {
  free: "1 question/day",
  bronze: "5 questions/day",
  silver: "10 questions/day",
  gold: "Unlimited",
};

const AskPage = () => {
  const router = useRouter();
  const { user } = useAuth();
  const [formData, setFormData] = useState({ title: "", body: "", tags: [] as string[] });
  const [newTag, setNewTag] = useState("");
  const [myPlan, setMyPlan] = useState("free");

  useEffect(() => {
    if (user) {
      axiosInstance.get("/api/subscription/my-plan")
        .then(res => setMyPlan(res.data.plan))
        .catch(() => {});
    }
  }, [user]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { id, value } = e.target;
    setFormData(prev => ({ ...prev, [id]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) { toast.error("Please login to ask a question"); router.push("/auth"); return; }
    if (!formData.title.trim()) { toast.error("Title is required"); return; }
    if (!formData.body.trim()) { toast.error("Body is required"); return; }
    try {
      const res = await axiosInstance.post("/question/ask", {
        postquestiondata: {
          questiontitle: formData.title,
          questionbody: formData.body,
          questiontags: formData.tags,
          userposted: (user as any).name,
          userid: (user as any)._id,
        },
      });
      if (res.data.data) { toast.success("Question posted successfully"); router.push("/"); }
    } catch (error: any) {
      const msg = error.response?.data?.message || "Something went wrong";
      toast.error(msg);
    }
  };

  const handleAddTag = (e: any) => {
    e.preventDefault();
    const t = newTag.trim();
    if (t && !formData.tags.includes(t) && formData.tags.length < 5) {
      setFormData({ ...formData, tags: [...formData.tags, t] });
      setNewTag("");
    }
  };

  const handleRemoveTag = (tag: string) =>
    setFormData({ ...formData, tags: formData.tags.filter(t => t !== tag) });

  return (
    <Mainlayout>
      <div className="max-w-6xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-semibold">Ask a public question</h1>
          <div className="text-sm text-gray-600 bg-orange-50 border border-orange-200 rounded-lg px-3 py-1.5">
            Your plan: <strong className="text-orange-700 capitalize">{myPlan}</strong> — {PLAN_LIMITS[myPlan]}
            {myPlan === "free" && (
              <Link href="/subscription" className="ml-2 text-blue-600 hover:underline">Upgrade</Link>
            )}
          </div>
        </div>
        <form onSubmit={handleSubmit}>
          <Card>
            <CardHeader>
              <CardTitle className="text-xl">Writing a good question</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <div>
                <Label htmlFor="title" className="text-base font-semibold">Title</Label>
                <p className="text-sm text-gray-600 mb-2">Be specific and imagine you're asking a question to another person.</p>
                <Input id="title" value={formData.title} onChange={handleChange} placeholder="e.g. How to center a div in CSS?" />
              </div>
              <div>
                <Label htmlFor="body" className="text-base font-semibold">What are the details of your problem?</Label>
                <p className="text-sm text-gray-600 mb-2">Introduce the problem and expand on what you put in the title. Minimum 20 characters.</p>
                <Textarea id="body" value={formData.body} onChange={handleChange} placeholder="Describe your problem in detail..." className="min-h-48" />
              </div>
              <div>
                <Label className="text-base font-semibold">Tags</Label>
                <p className="text-sm text-gray-600 mb-2">Add up to 5 tags to describe what your question is about.</p>
                <div className="flex gap-2 mb-2">
                  <Input value={newTag} onChange={e => setNewTag(e.target.value)} placeholder="e.g. javascript" />
                  <Button onClick={handleAddTag} variant="outline" size="sm" type="button" className="bg-orange-600 text-white">
                    <Plus className="w-4 h-4" />
                  </Button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {formData.tags.map(tag => (
                    <Badge key={tag} variant="secondary" className="bg-orange-100 text-orange-800 flex items-center gap-1">
                      {tag}
                      <button onClick={() => handleRemoveTag(tag)} className="ml-1 hover:text-red-600">
                        <X className="w-3 h-3" />
                      </button>
                    </Badge>
                  ))}
                </div>
              </div>
              <Button type="submit" className="bg-blue-600 text-white">Post your question</Button>
            </CardContent>
          </Card>
        </form>
      </div>
    </Mainlayout>
  );
};

export default AskPage;
