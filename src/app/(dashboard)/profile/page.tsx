"use client";

import { useState, useEffect } from "react";
import { useAuth } from "@/components/auth/auth-context";
import { createClient } from "@/lib/supabase/client";

const supabase = createClient();

type Profile = {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  role: string;
  avatar_url?: string | null;
  bio?: string | null;
};

export default function ProfilePage() {
  const { user } = useAuth();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [bio, setBio] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (!user) return;

    const fetchOrCreateProfile = async () => {
      // Try fetching profile
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .single();

      if (error && error.code !== "PGRST116") {
        console.error("Supabase fetch error:", error);
        setLoading(false);
        return;
      }

      if (!data) {
        // If no profile exists, create one
        const { data: newData, error: insertError } = await supabase
          .from("profiles")
          .insert([
            {
              id: user.id,
              first_name: user.first_name,
              last_name: user.last_name,
              email: user.email,
              role: user.role,
            },
          ])
          .select()
          .single();

        if (insertError) {
          console.error("Failed to create profile:", insertError);
        } else {
          setProfile(newData);
          setBio(newData.bio || "");
          setAvatarUrl(newData.avatar_url || "");
        }
      } else {
        setProfile(data);
        setBio(data.bio || "");
        setAvatarUrl(data.avatar_url || "");
      }

      setLoading(false);
    };

    fetchOrCreateProfile();
  }, [user]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || !profile) return;

    const file = e.target.files[0];
    const fileExt = file.name.split(".").pop();
    const fileName = `${profile.id}.${fileExt}`;
    const filePath = `avatars/${fileName}`;

    setUploading(true);

    // Upload to Supabase Storage
    const { error } = await supabase.storage
      .from("avatars")
      .upload(filePath, file, { upsert: true });

    if (error) {
      console.error("Upload error:", error);
      setUploading(false);
      return;
    }

    const { data } = supabase.storage.from("avatars").getPublicUrl(filePath);
    setAvatarUrl(data.publicUrl);

    // Update profile with new avatar URL
    await supabase
      .from("profiles")
      .update({ avatar_url: data.publicUrl })
      .eq("id", profile.id);

    setUploading(false);
  };

  const handleBioSave = async () => {
    if (!profile) return;

    await supabase
      .from("profiles")
      .update({ bio })
      .eq("id", profile.id);

    setProfile({ ...profile, bio });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
      </div>
    );
  }

  if (!profile) return <p>Profile not foundd.</p>;

  return (
    <div className="max-w-3xl mx-auto py-8 space-y-6">
      <h1 className="text-2xl font-bold">Profile</h1>

      {/* Avatar */}
      <div className="flex items-center space-x-4">
        <img
          src={avatarUrl || "/default-avatar.png"}
          alt="Avatar"
          className="w-24 h-24 rounded-full object-cover border"
        />
        <div>
          <label className="cursor-pointer text-sm text-blue-600 hover:underline">
            {uploading ? "Uploading..." : "Change Avatar"}
            <input type="file" className="hidden" onChange={handleFileChange} />
          </label>
        </div>
      </div>

      {/* Name / Email / Role */}
      <div className="space-y-1">
        <p>
          <strong>Name:</strong> {profile.first_name} {profile.last_name}
        </p>
        <p>
          <strong>Email:</strong> {profile.email}
        </p>
        <p>
          <strong>Role:</strong> {profile.role}
        </p>
      </div>

      {/* Bio */}
      <div className="space-y-2">
        <label className="block font-medium">Bio</label>
        <textarea
          className="w-full border rounded-md p-2"
          rows={4}
          value={bio}
          onChange={(e) => setBio(e.target.value)}
        />
        <button
          className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700"
          onClick={handleBioSave}
        >
          Save Bio
        </button>
      </div>
    </div>
  );
}