"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase/client";
import { photoUrl, useMe } from "@/lib/useMe";
import { OPEN_TO, type OpenTo, type Profile } from "@/lib/types";
import { Nav } from "@/components/Nav";

const maxBirthdate = () => {
  const d = new Date();
  d.setFullYear(d.getFullYear() - 18);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export default function Onboarding() {
  const me = useMe({ allowNoProfile: true });
  if (me.loading) return <main className="narrow"><p className="sub">Loading…</p></main>;
  return <ProfileForm userId={me.userId} profile={me.profile} />;
}

function ProfileForm({ userId, profile }: { userId: string; profile: Profile | null }) {
  const router = useRouter();
  const [name, setName] = useState(profile?.display_name ?? "");
  const [birthdate, setBirthdate] = useState(profile?.birthdate ?? "");
  const [area, setArea] = useState(profile?.neighbourhood ?? "");
  const [bio, setBio] = useState(profile?.bio ?? "");
  const [openTo, setOpenTo] = useState<OpenTo>(profile?.open_to ?? "Anything");
  const [photo, setPhoto] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const preview = useMemo(() => (photo ? URL.createObjectURL(photo) : null), [photo]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const isNew = !profile;
  const current = preview ?? photoUrl(profile?.photo_path ?? null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(""); setSaving(true);
    try {
      let photo_path = profile?.photo_path ?? null;
      if (photo) {
        if (photo.size > 5_000_000) throw new Error("Please choose a photo under 5 MB.");
        const ext = (photo.name.split(".").pop() || "jpg").toLowerCase();
        photo_path = `${userId}/avatar-${Date.now()}.${ext}`;
        const up = await supabase().storage.from("avatars").upload(photo_path, photo, { upsert: true, contentType: photo.type });
        if (up.error) throw up.error;
      }
      const { error } = await supabase().from("profiles").upsert({
        id: userId, display_name: name.trim(), birthdate, neighbourhood: area.trim() || null,
        bio: bio.trim() || null, open_to: openTo, photo_path,
      });
      if (error) throw error;
      router.replace("/now");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
      setSaving(false);
    }
  }

  return (
    <>
      {!isNew && <Nav />}
      <main className="narrow">
        <form className="panel glass form" onSubmit={save}>
          <h1 style={{ fontSize: 48 }}>{isNew ? <>Welcome to <em>vibes</em></> : "Your profile"}</h1>
          <p className="kick" style={{ margin: 0 }}>{isNew ? "A few things so people know who's glowing." : "This is what people see when you glow nearby."}</p>

          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <span className="av" style={{ width: 84, height: 84, fontSize: 30, background: "radial-gradient(circle at 32% 28%, #fff, var(--a1) 35%, var(--a2))" }}>
              {current ? <img src={current} alt="Your photo" /> : (name[0] ?? "?").toUpperCase()}
            </span>
            <div>
              <label htmlFor="photo">Photo</label>
              <input id="photo" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
            </div>
          </div>
          <div className="two">
            <div><label htmlFor="name">First name</label><input id="name" className="field" required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} /></div>
            <div><label htmlFor="birth">Date of birth</label><input id="birth" className="field" type="date" required max={maxBirthdate()} value={birthdate} onChange={(e) => setBirthdate(e.target.value)} /></div>
          </div>
          <div><label htmlFor="area">Neighbourhood</label><input id="area" className="field" maxLength={60} placeholder="Shoreditch" value={area} onChange={(e) => setArea(e.target.value)} /></div>
          <div><label htmlFor="bio">A line about you</label><textarea id="bio" className="field" rows={3} maxLength={300} value={bio} onChange={(e) => setBio(e.target.value)} /></div>
          <div><label>Usually open to</label>
            <div className="seg">{OPEN_TO.map((o) => <button type="button" key={o} aria-pressed={openTo === o} onClick={() => setOpenTo(o)}>{o}</button>)}</div>
          </div>
          <p className="sub" style={{ margin: 0 }}>You must be 18 or over. Only your age is shown, never your birthday.</p>
          {error && <p className="err">{error}</p>}
          <button className="btn" disabled={saving}>{saving ? "Saving…" : isNew ? "Start glowing" : "Save profile"}</button>
        </form>
      </main>
    </>
  );
}
