import { useState } from "react";
import { FaGoogle } from "react-icons/fa";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithPopup,
} from "firebase/auth";
import { auth } from "../firebase/firebase";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";

const provider = new GoogleAuthProvider();

function Auth() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState("login");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  const login = async () => {
    setBusy(true);
    try {
      await signInWithEmailAndPassword(auth, email, password);
      toast.success("Giriş başarılı!");
      navigate("/");
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const register = async () => {
    setBusy(true);
    try {
      await createUserWithEmailAndPassword(auth, email, password);
      toast.success("Kayıt başarılı!");
      navigate("/");
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const google = async () => {
    setBusy(true);
    try {
      await signInWithPopup(auth, provider);
      toast.success("Google ile giriş yapıldı.");
      navigate("/");
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (busy) return;
    if (!email.trim() || !password) {
      toast.error("E-posta ve şifre girin.");
      return;
    }
    if (mode === "login") void login();
    else void register();
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-slate-800 via-slate-900 to-black">
      <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-800/50 p-8 text-center shadow-2xl backdrop-blur-md">
        <h1 className="mb-2 text-3xl font-bold text-indigo-400">Smart Cloud</h1>
        <p className="mb-6 text-slate-400">Sisteme giriş yapın veya kayıt olun</p>

        <div className="mb-6 flex rounded-xl border border-slate-600 bg-slate-900/60 p-1">
          <button
            type="button"
            onClick={() => setMode("login")}
            className={`flex-1 rounded-lg py-2 text-sm font-semibold transition ${
              mode === "login" ? "bg-indigo-500 text-white shadow" : "text-slate-400 hover:text-white"
            }`}
          >
            Giriş
          </button>
          <button
            type="button"
            onClick={() => setMode("register")}
            className={`flex-1 rounded-lg py-2 text-sm font-semibold transition ${
              mode === "register" ? "bg-emerald-600 text-white shadow" : "text-slate-400 hover:text-white"
            }`}
          >
            Kayıt
          </button>
        </div>

        <form className="space-y-4 text-left" onSubmit={handleSubmit}>
          <input
            type="email"
            name="email"
            autoComplete="email"
            placeholder="E-posta adresi"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={busy}
            className="w-full rounded-lg border border-slate-600 bg-slate-900/80 px-4 py-3 text-slate-200 placeholder-slate-500 transition-all focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-60"
          />
          <input
            type="password"
            name="password"
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            placeholder="Şifre"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={busy}
            className="w-full rounded-lg border border-slate-600 bg-slate-900/80 px-4 py-3 text-slate-200 placeholder-slate-500 transition-all focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-60"
          />

          <button
            type="submit"
            disabled={busy}
            className={`w-full btn ${
              mode === "login" ? "btn-primary" : "bg-emerald-600 hover:bg-emerald-500 text-white shadow-md focus:ring-emerald-500"
            }`}
          >
            {busy ? "İşleniyor..." : mode === "login" ? "Giriş yap" : "Kayıt ol"}
          </button>
          <p className="text-center text-xs text-slate-500">
            Enter ile {mode === "login" ? "giriş" : "kayıt"} yapılır.
          </p>
        </form>

        <div className="relative flex items-center py-4">
          <div className="flex-grow border-t border-slate-600"></div>
          <span className="mx-4 flex-shrink-0 text-sm text-slate-500">veya</span>
          <div className="flex-grow border-t border-slate-600"></div>
        </div>

        <button
          type="button"
          onClick={() => google()}
          disabled={busy}
          className="w-full btn btn-outline gap-2 py-3 bg-slate-700/50 hover:bg-slate-700 text-white border-slate-600"
        >
          <FaGoogle className="text-indigo-400" /> Google ile devam et
        </button>
      </div>
    </div>
  );
}

export default Auth;
