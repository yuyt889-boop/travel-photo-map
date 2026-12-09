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

// 写真の保存日時を、日本語の年月日表示に整形する。
function formatDate(value: string) {
  return new Intl.DateTimeFormat("ja-JP", {
    day: "numeric",
    year: "numeric",
    month: "long",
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

// APIキーの有無に応じて、プレビューまたは操作可能なGoogleマップを表示する。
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
      <div className="map-placeholder" role="img" aria-label="東京周辺の地図プレビュー">
        <div className="map-grid" />
        <div className="map-water" />
        <div className="map-road road-one" />
        <div className="map-road road-two" />
        <div className="map-road road-three" />
        <div className="map-park"><span>代々木公園</span></div>
        <div className="map-river" />
        <div className="map-place place-one">新宿</div>
        <div className="map-place place-two">渋谷</div>
        <div className="map-place place-three">千代田</div>
        <div className="map-preview-pin"><AppIcon name="pin" size={27} /></div>
        <div className="map-zoom"><button aria-label="拡大">+</button><button aria-label="縮小">−</button></div>
        <div className="map-attribution">地図のプレビュー · Google Maps APIキーを設定すると利用できます</div>
      </div>
    );
  }

  return (
    <APIProvider apiKey={googleMapsKey} language="ja" region="JP">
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
            title={photo.caption || "旅行の写真"}
            onClick={() => onPhotoSelect(photo)}
          />
        ))}
        {selectedLocation && (
          <Marker
            position={selectedLocation}
            title="選択中の地点"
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
      if (error) setErrorMessage(`ログイン状態を確認できませんでした: ${error.message}`);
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
        setErrorMessage(`写真を読み込めませんでした: ${error.message}`);
        return;
      }

      const results = await Promise.all(
        (data ?? []).map(async (photo) => {
          const { data: signed, error: signedError } = await supabase.storage
            .from("travel-photos")
            .createSignedUrl(photo.storage_path, 3600);
          if (signedError) {
            setErrorMessage(`保存した写真を開けませんでした: ${signedError.message}`);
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
      setErrorMessage(`認証に失敗しました: ${result.error.message}`);
      return;
    }
    if (authMode === "sign-up" && !result.data.session) {
      setNotice("確認メールを受信トレイで確認し、メールアドレスを認証してからログインしてください。");
    } else {
      setNotice("ログインしました。旅の思い出をご覧いただけます。");
    }
    setAuthMode(null);
    setPassword("");
  }

  async function handleSignOut() {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) setErrorMessage(`ログアウトできませんでした: ${error.message}`);
  }

  async function handleUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !user || !uploadFile || !selectedLocation) return;
    if (!allowedTypes.includes(uploadFile.type)) {
      setErrorMessage("JPEG、PNG、WebP形式の画像を選択してください。");
      return;
    }
    if (uploadFile.size > maxFileSize) {
      setErrorMessage("写真のサイズは10 MB以下にしてください。");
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
      setErrorMessage(`写真をアップロードできませんでした: ${uploadError.message}`);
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
          ? `写真の情報を保存できませんでした（${insertError.message}）。アップロードしたファイルの削除にも失敗しました（${cleanupError.message}）。`
          : `写真の情報を保存できませんでした: ${insertError.message}`,
      );
      return;
    }

    setBusy(false);
    setShowUploader(false);
    setCaption("");
    setUploadFile(null);
    setNotice("思い出を地図に保存しました。");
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
        <a className="brand" href="#" aria-label="roamnotes ホーム">
          <span className="brand-mark"><AppIcon name="pin" size={22} /></span>
          <span className="brand-name">roam<span>notes</span></span>
        </a>

        <div className="sidebar-label">あなたの旅の記録</div>
        <button className="nav-item nav-item-active" type="button">
          <AppIcon name="compass" size={19} /><span>マップ</span>
          <span className="nav-count">{savedCount}</span>
        </button>
        <div className="sidebar-divider" />
        <div className="collection-heading">
          <span className="sidebar-label">コレクション</span>
        </div>
        <button className="collection-item" type="button" onClick={() => setActivePhoto(null)}>
          <span className="collection-dot" /><span>すべての思い出</span><span className="collection-count">{savedCount}</span>
        </button>
        <div className="sidebar-bottom">
          <div className="sidebar-tip">
            <span className="tip-icon">✳</span>
            <p>訪れた場所には物語がある。<br /><strong>大切な思い出を残そう。</strong></p>
          </div>
          {user ? (
            <div className="profile-row">
              <span className="avatar">{(user.email?.[0] ?? "Y").toUpperCase()}</span>
              <span className="profile-email">{user.email}</span>
              <button className="sign-out" type="button" onClick={handleSignOut}>ログアウト</button>
            </div>
          ) : (
            <button className="sidebar-login" type="button" onClick={() => setAuthMode("sign-in")}>
              <span className="avatar">Y</span><span>ログイン</span>
            </button>
          )}
        </div>
      </aside>

      <section className="workspace">
        <header className="topbar">
          <div className="breadcrumb"><span>旅の記録</span><span className="breadcrumb-slash">/</span><strong>すべての思い出</strong></div>
          <div className="topbar-actions">
            <span className="privacy-label"><span className="privacy-dot" /> 自分だけの記録</span>
            {user ? (
              <button className="primary-button" type="button" onClick={() => {
                setErrorMessage("");
                if (!selectedLocation) {
                  setNotice("先に地図上の場所を選び、そこに写真を追加してください。");
                  return;
                }
                setShowUploader(true);
              }}>
                <AppIcon name="camera" size={17} /> 思い出を追加
              </button>
            ) : (
              <button className="primary-button" type="button" onClick={() => setAuthMode("sign-in")}>
                ログイン <AppIcon name="arrow" size={16} />
              </button>
            )}
          </div>
        </header>

        <div className="content">
          <div className="intro-row">
            <div>
              <p className="eyebrow">旅の記憶を、ひとつずつ</p>
              <h1>思い出を、<em>地図に。</em></h1>
              <p className="intro-copy">心に残る場所を、写真と一緒に記録しよう。</p>
            </div>
            <div className="memory-total"><span>{String(savedCount).padStart(2, "0")}</span><small>保存した思い出</small></div>
          </div>

          {(setupNeeded || !googleMapsKey) && (
            <div className="setup-notice">
              <span className="setup-icon">i</span>
              <span>
                {setupNeeded
                  ? <>{!supabase && "Supabaseが設定されていません。 "}{!googleMapsKey && "Google Mapsが設定されていません。 "}<code>.env.local</code>に公開用の設定値を追加してください。詳しくは<strong>README.md</strong>をご覧ください。</>
                  : <>地図のプレビューを表示しています。地図を操作して場所を選ぶには、<code>.env.local</code>に<code>NEXT_PUBLIC_GOOGLE_MAPS_API_KEY</code>を設定してください。</>}
              </span>
            </div>
          )}
          {notice && <div className="inline-notice" role="status">{notice}</div>}
          {errorMessage && <div className="inline-error" role="alert">{errorMessage}</div>}

          <div className="map-layout">
            <section className="map-panel" aria-label="旅行の地図">
              <div className="map-toolbar">
                <div className="map-toolbar-title"><span className="live-dot" /> 地図 <span className="map-toolbar-separator">·</span> <span className="map-location-label">{selectedLocation ? "場所を選択中" : "東京、日本"}</span></div>
                <button className="map-action" type="button" onClick={() => {
                  setSelectedLocation(initialCenter);
                  setActivePhoto(null);
                  setNotice("東京を選択しました。写真を追加して思い出を保存できます。");
                }}>
                  <AppIcon name="pin" size={15} /> <span>東京を選択</span>
                </button>
              </div>
              <div className="map-canvas">
                <LocationMap
                  photos={photos}
                  selectedLocation={selectedLocation}
                  onLocationSelect={(location) => {
                    setSelectedLocation(location);
                    setActivePhoto(null);
                    setNotice("場所を選択しました。ログインして写真を追加すると、思い出を保存できます。");
                  }}
                  onPhotoSelect={choosePhoto}
                />
                <div className="map-hint"><span className="hint-pin"><AppIcon name="pin" size={15} /></span><span>地図をクリックして場所を選択</span></div>
                {activePhoto && (
                  <div className="photo-popover">
                    <button className="popover-close" type="button" aria-label="写真の詳細を閉じる" onClick={() => setActivePhoto(null)}><AppIcon name="close" size={15} /></button>
                    <Image src={activePhoto.signedUrl} alt={activePhoto.caption || "旅の思い出"} width={150} height={96} unoptimized />
                    <div className="popover-caption">{activePhoto.caption || "忘れたくないひととき"}</div>
                    <div className="popover-date">{formatDate(activePhoto.inserted_at)}</div>
                  </div>
                )}
              </div>
              <div className="map-footer">
                <span><span className="legend-dot" /> あなたの思い出</span>
                <span className="map-footer-note">保存した場所はあなただけが見られます</span>
              </div>
            </section>

            <aside className="memories-panel">
              <div className="memories-heading">
                <div><p className="eyebrow">旅のひとコマ</p><h2>最近の思い出</h2></div>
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
                        <strong>{photo.caption || "忘れたくないひととき"}</strong>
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
                  <h3>ここから旅の記録が始まります</h3>
                  <p>お気に入りの場所にピンを立て、写真を追加して、地図に思い出を残しましょう。</p>
                  {!user && (
                    <button className="text-button" type="button" onClick={() => setAuthMode("sign-up")}>アカウントを作成 <AppIcon name="arrow" size={15} /></button>
                  )}
                  {user && !showUploader && (
                    <button className="text-button" type="button" onClick={() => {
                      if (!selectedLocation) {
                        setNotice("先に地図上の場所を選び、そこに写真を追加してください。");
                      } else {
                        setShowUploader(true);
                      }
                    }}>最初の写真を追加 <AppIcon name="arrow" size={15} /></button>
                  )}
                </div>
              )}
              <div className="memories-footer">
                <span>いつか、このピンがあなただけの物語に。</span>
                <span className="footer-sparkle">✳</span>
              </div>
            </aside>
          </div>
          <footer className="page-footer"><span>心に残る場所のための旅の記録。</span><span>あなただけのプライベートマップ <span className="footer-lock">·</span></span></footer>
        </div>
      </section>

      {authMode && (
        <div className="modal-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setAuthMode(null);
        }}>
          <section className="dialog-card" role="dialog" aria-modal="true" aria-labelledby="auth-title">
            <button className="dialog-close" type="button" aria-label="閉じる" onClick={() => setAuthMode(null)}><AppIcon name="close" /></button>
            <span className="dialog-mark"><AppIcon name="pin" size={23} /></span>
            <p className="eyebrow">あなただけの旅の記録</p>
            <h2 id="auth-title">{authMode === "sign-in" ? "おかえりなさい。" : "旅の思い出を残そう。"}</h2>
            <p className="dialog-copy">{authMode === "sign-in" ? "ログインして、保存した場所を見てみましょう。" : "お気に入りの場所を記録する、あなただけの地図を作りましょう。"}</p>
            <form className="dialog-form" onSubmit={handleAuth}>
              <label htmlFor="email">メールアドレス</label>
              <input id="email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
              <label htmlFor="password">パスワード</label>
              <input id="password" type="password" autoComplete={authMode === "sign-in" ? "current-password" : "new-password"} minLength={6} value={password} onChange={(event) => setPassword(event.target.value)} required />
              <button className="primary-button dialog-submit" type="submit" disabled={busy || setupNeeded}>{busy ? "処理中…" : authMode === "sign-in" ? "ログイン" : "アカウントを作成"} <AppIcon name="arrow" size={16} /></button>
            </form>
            {setupNeeded && <p className="dialog-hint">先にSupabaseのURLと公開キーを<code>.env.local</code>に設定してください。</p>}
            <p className="dialog-switch">
              {authMode === "sign-in" ? "初めてご利用ですか？" : "すでにアカウントをお持ちですか？"}{" "}
              <button type="button" onClick={() => setAuthMode(authMode === "sign-in" ? "sign-up" : "sign-in")}>
                {authMode === "sign-in" ? "新規登録" : "ログイン"}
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
            <button className="dialog-close" type="button" aria-label="閉じる" onClick={() => setShowUploader(false)}><AppIcon name="close" /></button>
            <span className="dialog-mark"><AppIcon name="camera" size={22} /></span>
            <p className="eyebrow">この瞬間を記録する</p>
            <h2 id="upload-title">思い出の場所を残そう。</h2>
            <p className="dialog-copy">選択した場所: {selectedLocation?.lat.toFixed(4)}, {selectedLocation?.lng.toFixed(4)}</p>
            <form className="dialog-form" onSubmit={handleUpload}>
              <label htmlFor="photo-caption">ひとことメモ <span className="optional-label">任意</span></label>
              <input id="photo-caption" type="text" maxLength={140} placeholder="京都で過ごした最高の午後…" value={caption} onChange={(event) => setCaption(event.target.value)} />
              <label htmlFor="photo-file">写真を選択</label>
              <input id="photo-file" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setUploadFile(event.target.files?.[0] ?? null)} required />
              <p className="upload-hint">JPEG、PNG、WebP形式 · 10 MBまで</p>
              <button className="primary-button dialog-submit" type="submit" disabled={busy || !uploadFile}>
                <AppIcon name="upload" size={17} /> {busy ? "保存しています…" : "思い出を保存"}
              </button>
            </form>
          </section>
        </div>
      )}
      <span className="sr-only" aria-live="polite">{authReady ? "" : "旅の記録を読み込み中"}</span>
    </main>
  );
}
