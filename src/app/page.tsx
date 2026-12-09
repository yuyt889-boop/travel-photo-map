"use client";

import { APIProvider, Map, Marker } from "@vis.gl/react-google-maps";
import Image from "next/image";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase";

type Coordinates = { lat: number; lng: number };
type Photo = {
  id: string;
  caption: string;
  latitude: number;
  longitude: number;
  inserted_at: string;
  signedUrl: string;
};
type AuthMode = "sign-in" | "sign-up";

const initialCenter = { lat: 35.6812, lng: 139.7671 };
const maxFileSize = 10 * 1024 * 1024;
const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
const googleMapsKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? "";

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(value));
}

function AppIcon({ name, size = 20 }: { name: string; size?: number }) {
  const shared = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
  };

  if (name === "pin") {
    return <svg {...shared}><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></svg>;
  }
  if (name === "camera") {
    return <svg {...shared}><path d="M14 5h-4L8.5 7H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3.5L14 5Z" /><circle cx="12" cy="13" r="3" /></svg>;
  }
  if (name === "compass") {
    return <svg {...shared}><circle cx="12" cy="12" r="9" /><path d="m15.5 8.5-2.2 4.8-4.8 2.2 2.2-4.8 4.8-2.2Z" /></svg>;
  }
  if (name === "close") {
    return <svg {...shared}><path d="m18 6-12 12M6 6l12 12" /></svg>;
  }
  if (name === "upload") {
    return <svg {...shared}><path d="M12 16V4m0 0L7 9m5-5 5 5" /><path d="M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" /></svg>;
  }
  return <svg {...shared}><path d="M5 12h14M13 6l6 6-6 6" /></svg>;
}

function LocationMap({
  photos,
  selectedLocation,
  onLocationSelect,
  onPhotoSelect,
}: {
  photos: Photo[];
  selectedLocation: Coordinates | null;
  onLocationSelect: (coordinates: Coordinates) => void;
  onPhotoSelect: (photo: Photo) => void;
}) {
  if (!googleMapsKey) {
    return (
      <div className="map-placeholder" role="img" aria-label="Map preview of central Tokyo">
        <div className="map-grid" />
        <div className="map-water" />
        <div className="map-road road-one" />
        <div className="map-road road-two" />
        <div className="map-road road-three" />
        <div className="map-park"><span>YOYOGI PARK</span></div>
        <div className="map-river" />
        <div className="map-place place-one">SHINJUKU</div>
        <div className="map-place place-two">SHIBUYA</div>
        <div className="map-place place-three">CHIYODA</div>
        <div className="map-preview-pin"><AppIcon name="pin" size={27} /></div>
        <div className="map-zoom"><button aria-label="Zoom in">+</button><button aria-label="Zoom out">−</button></div>
        <div className="map-attribution">Map preview · Connect a Google Maps key to explore</div>
      </div>
    );
  }

  return (
    <APIProvider apiKey={googleMapsKey}>
      <Map
        defaultCenter={initialCenter}
        defaultZoom={12}
        gestureHandling="greedy"
        disableDefaultUI
        zoomControl
        mapTypeControl={false}
        streetViewControl={false}
        fullscreenControl={false}
        clickableIcons={false}
        onClick={(event) => {
          if (event.detail.latLng) onLocationSelect(event.detail.latLng);
        }}
        className="google-map"
      >
        {photos.map((photo) => (
          <Marker
            key={photo.id}
            position={{ lat: photo.latitude, lng: photo.longitude }}
            title={photo.caption || "Travel photo"}
            onClick={() => onPhotoSelect(photo)}
          />
        ))}
        {selectedLocation && (
          <Marker
            position={selectedLocation}
            title="Selected location"
            icon={{
              path: google.maps.SymbolPath.CIRCLE,
              scale: 9,
              fillColor: "#e76f51",
              fillOpacity: 1,
              strokeColor: "#ffffff",
              strokeWeight: 3,
            }}
          />
        )}
      </Map>
    </APIProvider>
  );
}

export default function Home() {
  const supabase = useMemo<SupabaseClient | null>(() => {
    return createSupabaseBrowserClient();
  }, []);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(!supabase);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [selectedLocation, setSelectedLocation] = useState<Coordinates | null>(null);
  const [activePhoto, setActivePhoto] = useState<Photo | null>(null);
  const [authMode, setAuthMode] = useState<AuthMode | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [caption, setCaption] = useState("");
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [showUploader, setShowUploader] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (!supabase) return;

    let active = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) setErrorMessage(error.message);
      setUser(data.session?.user ?? null);
      setAuthReady(true);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      if (!session) setPhotos([]);
      setNotice("");
      setErrorMessage("");
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [supabase]);

  useEffect(() => {
    if (!supabase || !user) return;

    let active = true;
    void (async () => {
      const { data, error } = await supabase
        .from("photos")
        .select("id, caption, latitude, longitude, inserted_at, storage_path")
        .eq("user_id", user.id)
        .order("inserted_at", { ascending: false });

      if (!active) return;
      if (error) {
        setErrorMessage(`Could not load your photos: ${error.message}`);
        return;
      }

      const results = await Promise.all(
        (data ?? []).map(async (photo) => {
          const { data: signed, error: signedError } = await supabase.storage
            .from("travel-photos")
            .createSignedUrl(photo.storage_path, 3600);
          if (signedError) {
            setErrorMessage(`Could not open a saved photo: ${signedError.message}`);
            return null;
          }
          return { ...photo, signedUrl: signed.signedUrl } as Photo;
        }),
      );
      if (active) setPhotos(results.filter((photo): photo is Photo => photo !== null));
    })();

    return () => {
      active = false;
    };
  }, [supabase, user, refreshKey]);

  async function handleAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setErrorMessage("");
    setNotice("");

    const result = authMode === "sign-up"
      ? await supabase.auth.signUp({ email, password })
      : await supabase.auth.signInWithPassword({ email, password });

    setBusy(false);
    if (result.error) {
      setErrorMessage(result.error.message);
      return;
    }
    if (authMode === "sign-up" && !result.data.session) {
      setNotice("Check your inbox to confirm your email, then sign in.");
    } else {
      setNotice("You’re signed in. Your travel memories are ready.");
    }
    setAuthMode(null);
    setPassword("");
  }

  async function handleSignOut() {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) setErrorMessage(error.message);
  }

  async function handleUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !user || !uploadFile || !selectedLocation) return;
    if (!allowedTypes.includes(uploadFile.type)) {
      setErrorMessage("Choose a JPEG, PNG, or WebP image.");
      return;
    }
    if (uploadFile.size > maxFileSize) {
      setErrorMessage("Photos must be 10 MB or smaller.");
      return;
    }

    setBusy(true);
    setErrorMessage("");
    setNotice("");
    const extension = uploadFile.type.split("/")[1].replace("jpeg", "jpg");
    const storagePath = `${user.id}/${crypto.randomUUID()}.${extension}`;
    const { error: uploadError } = await supabase.storage
      .from("travel-photos")
      .upload(storagePath, uploadFile, {
        contentType: uploadFile.type,
        cacheControl: "3600",
        upsert: false,
      });

    if (uploadError) {
      setBusy(false);
      setErrorMessage(`Photo upload failed: ${uploadError.message}`);
      return;
    }

    const { error: insertError } = await supabase.from("photos").insert({
      user_id: user.id,
      storage_path: storagePath,
      caption: caption.trim(),
      latitude: selectedLocation.lat,
      longitude: selectedLocation.lng,
    });

    if (insertError) {
      const { error: cleanupError } = await supabase.storage
        .from("travel-photos")
        .remove([storagePath]);
      setBusy(false);
      setErrorMessage(
        cleanupError
          ? `Photo details could not be saved (${insertError.message}); the uploaded file could not be removed (${cleanupError.message}).`
          : `Photo details could not be saved: ${insertError.message}`,
      );
      return;
    }

    setBusy(false);
    setShowUploader(false);
    setCaption("");
    setUploadFile(null);
    setNotice("Memory saved to your map.");
    setRefreshKey((key) => key + 1);
  }

  function choosePhoto(photo: Photo) {
    setActivePhoto(photo);
    setSelectedLocation({ lat: photo.latitude, lng: photo.longitude });
  }

  const savedCount = photos.length;
  const setupNeeded = !supabase;

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#" aria-label="Wanderlog home">
          <span className="brand-mark"><AppIcon name="pin" size={22} /></span>
          <span className="brand-name">roam<span>notes</span></span>
        </a>

        <div className="sidebar-label">YOUR JOURNAL</div>
        <button className="nav-item nav-item-active" type="button">
          <AppIcon name="compass" size={19} /><span>My map</span>
          <span className="nav-count">{savedCount}</span>
        </button>
        <div className="sidebar-divider" />
        <div className="collection-heading">
          <span className="sidebar-label">COLLECTION</span>
          <span className="collection-year">2026</span>
        </div>
        <button className="collection-item" type="button" onClick={() => setActivePhoto(null)}>
          <span className="collection-dot" /><span>All memories</span><span className="collection-count">{savedCount}</span>
        </button>
        <div className="sidebar-bottom">
          <div className="sidebar-tip">
            <span className="tip-icon">✳</span>
            <p>Every place has a story.<br /><strong>Keep yours close.</strong></p>
          </div>
          {user ? (
            <div className="profile-row">
              <span className="avatar">{(user.email?.[0] ?? "Y").toUpperCase()}</span>
              <span className="profile-email">{user.email}</span>
              <button className="sign-out" type="button" onClick={handleSignOut}>Sign out</button>
            </div>
          ) : (
            <button className="sidebar-login" type="button" onClick={() => setAuthMode("sign-in")}>
              <span className="avatar">Y</span><span>Sign in to sync your map</span>
            </button>
          )}
        </div>
      </aside>

      <section className="workspace">
        <header className="topbar">
          <div className="breadcrumb"><span>My journal</span><span className="breadcrumb-slash">/</span><strong>All memories</strong></div>
          <div className="topbar-actions">
            <span className="privacy-label"><span className="privacy-dot" /> Private journal</span>
            {user ? (
              <button className="primary-button" type="button" onClick={() => {
                setErrorMessage("");
                if (!selectedLocation) {
                  setNotice("Tap a spot on the map first, then add a photo there.");
                  return;
                }
                setShowUploader(true);
              }}>
                <AppIcon name="camera" size={17} /> Add a memory
              </button>
            ) : (
              <button className="primary-button" type="button" onClick={() => setAuthMode("sign-in")}>
                Sign in <AppIcon name="arrow" size={16} />
              </button>
            )}
          </div>
        </header>

        <div className="content">
          <div className="intro-row">
            <div>
              <p className="eyebrow">YOUR WORLD, IN MOMENTS</p>
              <h1>A map of <em>memories.</em></h1>
              <p className="intro-copy">Pin the places that stay with you.</p>
            </div>
            <div className="memory-total"><span>{String(savedCount).padStart(2, "0")}</span><small>{savedCount === 1 ? "MEMORY" : "MEMORIES"} SAVED</small></div>
          </div>

          {(setupNeeded || !googleMapsKey) && (
            <div className="setup-notice">
              <span className="setup-icon">i</span>
              <span>
                {setupNeeded
                  ? <>{!supabase && "Supabase is not configured. "}{!googleMapsKey && "Google Maps is not configured. "}Add public values in <code>.env.local</code>; see <strong>README.md</strong>.</>
                  : <>Your map preview is ready. Add <code>NEXT_PUBLIC_GOOGLE_MAPS_API_KEY</code> in <code>.env.local</code> to explore and pick locations.</>}
              </span>
            </div>
          )}
          {notice && <div className="inline-notice" role="status">{notice}</div>}
          {errorMessage && <div className="inline-error" role="alert">{errorMessage}</div>}

          <div className="map-layout">
            <section className="map-panel" aria-label="Travel map">
              <div className="map-toolbar">
                <div className="map-toolbar-title"><span className="live-dot" /> WORLD MAP <span className="map-toolbar-separator">·</span> <span className="map-location-label">{selectedLocation ? "LOCATION SELECTED" : "TOKYO, JAPAN"}</span></div>
                <button className="map-action" type="button" onClick={() => {
                  setSelectedLocation(initialCenter);
                  setActivePhoto(null);
                  setNotice("Tokyo selected. Add a memory to save it.");
                }}>
                  <AppIcon name="pin" size={15} /> <span>Choose Tokyo</span>
                </button>
              </div>
              <div className="map-canvas">
                <LocationMap
                  photos={photos}
                  selectedLocation={selectedLocation}
                  onLocationSelect={(location) => {
                    setSelectedLocation(location);
                    setActivePhoto(null);
                    setNotice("Spot selected. Sign in and add a photo to save this memory.");
                  }}
                  onPhotoSelect={choosePhoto}
                />
                <div className="map-hint"><span className="hint-pin"><AppIcon name="pin" size={15} /></span><span>Click anywhere to pin a memory</span></div>
                {activePhoto && (
                  <div className="photo-popover">
                    <button className="popover-close" type="button" aria-label="Close photo details" onClick={() => setActivePhoto(null)}><AppIcon name="close" size={15} /></button>
                    <Image src={activePhoto.signedUrl} alt={activePhoto.caption || "Travel memory"} width={150} height={96} unoptimized />
                    <div className="popover-caption">{activePhoto.caption || "A moment worth remembering"}</div>
                    <div className="popover-date">{formatDate(activePhoto.inserted_at)}</div>
                  </div>
                )}
              </div>
              <div className="map-footer">
                <span><span className="legend-dot" /> Your memories</span>
                <span className="map-footer-note">Only you can see your saved places</span>
              </div>
            </section>

            <aside className="memories-panel">
              <div className="memories-heading">
                <div><p className="eyebrow">THE LITTLE THINGS</p><h2>Recent memories</h2></div>
                <span className="memories-number">{String(savedCount).padStart(2, "0")}</span>
              </div>

              {photos.length > 0 ? (
                <div className="memory-list">
                  {photos.slice(0, 8).map((photo) => (
                    <button
                      className={`memory-card${activePhoto?.id === photo.id ? " memory-card-active" : ""}`}
                      key={photo.id}
                      type="button"
                      onClick={() => choosePhoto(photo)}
                    >
                      <Image src={photo.signedUrl} alt="" width={56} height={56} unoptimized className="memory-thumb" />
                      <span className="memory-card-copy">
                        <strong>{photo.caption || "A moment worth remembering"}</strong>
                        <span><AppIcon name="pin" size={12} /> {photo.latitude.toFixed(3)}, {photo.longitude.toFixed(3)}</span>
                        <small>{formatDate(photo.inserted_at)}</small>
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="empty-memories">
                  <div className="empty-illustration">
                    <span className="empty-sun" />
                    <span className="empty-hill hill-back" />
                    <span className="empty-hill hill-front" />
                    <span className="empty-pin"><AppIcon name="pin" size={20} /></span>
                  </div>
                  <h3>Your story starts here</h3>
                  <p>Drop a pin on a place you love. Add a photo and let the memories find their way onto your map.</p>
                  {!user && (
                    <button className="text-button" type="button" onClick={() => setAuthMode("sign-up")}>Create your journal <AppIcon name="arrow" size={15} /></button>
                  )}
                  {user && !showUploader && (
                    <button className="text-button" type="button" onClick={() => {
                      if (!selectedLocation) {
                        setNotice("Tap a spot on the map first, then add a photo there.");
                      } else {
                        setShowUploader(true);
                      }
                    }}>Add your first photo <AppIcon name="arrow" size={15} /></button>
                  )}
                </div>
              )}
              <div className="memories-footer">
                <span>One day, all these dots will be a story.</span>
                <span className="footer-sparkle">✳</span>
              </div>
            </aside>
          </div>
          <footer className="page-footer"><span>Made for the places that made you.</span><span>YOUR JOURNAL, YOURS ONLY <span className="footer-lock">·</span></span></footer>
        </div>
      </section>

      {authMode && (
        <div className="modal-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setAuthMode(null);
        }}>
          <section className="dialog-card" role="dialog" aria-modal="true" aria-labelledby="auth-title">
            <button className="dialog-close" type="button" aria-label="Close" onClick={() => setAuthMode(null)}><AppIcon name="close" /></button>
            <span className="dialog-mark"><AppIcon name="pin" size={23} /></span>
            <p className="eyebrow">YOUR JOURNAL AWAITS</p>
            <h2 id="auth-title">{authMode === "sign-in" ? "Welcome back." : "Start collecting moments."}</h2>
            <p className="dialog-copy">{authMode === "sign-in" ? "Sign in to see the places you’ve saved." : "Create a private map for the places you love."}</p>
            <form className="dialog-form" onSubmit={handleAuth}>
              <label htmlFor="email">Email address</label>
              <input id="email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
              <label htmlFor="password">Password</label>
              <input id="password" type="password" autoComplete={authMode === "sign-in" ? "current-password" : "new-password"} minLength={6} value={password} onChange={(event) => setPassword(event.target.value)} required />
              <button className="primary-button dialog-submit" type="submit" disabled={busy || setupNeeded}>{busy ? "One moment…" : authMode === "sign-in" ? "Sign in" : "Create account"} <AppIcon name="arrow" size={16} /></button>
            </form>
            {setupNeeded && <p className="dialog-hint">Add your Supabase URL and anon key to <code>.env.local</code> first.</p>}
            <p className="dialog-switch">
              {authMode === "sign-in" ? "New to roamnotes?" : "Already have a journal?"}{" "}
              <button type="button" onClick={() => setAuthMode(authMode === "sign-in" ? "sign-up" : "sign-in")}>
                {authMode === "sign-in" ? "Create an account" : "Sign in"}
              </button>
            </p>
          </section>
        </div>
      )}

      {showUploader && user && (
        <div className="modal-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setShowUploader(false);
        }}>
          <section className="dialog-card upload-dialog" role="dialog" aria-modal="true" aria-labelledby="upload-title">
            <button className="dialog-close" type="button" aria-label="Close" onClick={() => setShowUploader(false)}><AppIcon name="close" /></button>
            <span className="dialog-mark"><AppIcon name="camera" size={22} /></span>
            <p className="eyebrow">SAVE THIS MOMENT</p>
            <h2 id="upload-title">A place to remember.</h2>
            <p className="dialog-copy">Your pin is set at {selectedLocation?.lat.toFixed(4)}, {selectedLocation?.lng.toFixed(4)}.</p>
            <form className="dialog-form" onSubmit={handleUpload}>
              <label htmlFor="photo-caption">A little note <span className="optional-label">OPTIONAL</span></label>
              <input id="photo-caption" type="text" maxLength={140} placeholder="The best afternoon in Kyoto…" value={caption} onChange={(event) => setCaption(event.target.value)} />
              <label htmlFor="photo-file">Choose a photo</label>
              <input id="photo-file" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setUploadFile(event.target.files?.[0] ?? null)} required />
              <p className="upload-hint">JPEG, PNG or WebP · Up to 10 MB</p>
              <button className="primary-button dialog-submit" type="submit" disabled={busy || !uploadFile}>
                <AppIcon name="upload" size={17} /> {busy ? "Saving your memory…" : "Save memory"}
              </button>
            </form>
          </section>
        </div>
      )}
      <span className="sr-only" aria-live="polite">{authReady ? "" : "Loading your journal"}</span>
    </main>
  );
}
