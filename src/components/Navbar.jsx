import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { auth } from "../firebase/firebase";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { toast } from "react-toastify";

function Navbar() {
  const [user, setUser] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    // Kullanıcının giriş yapıp yapmadığını dinliyoruz
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
    });
    return () => unsubscribe();
  }, []);

  const logout = async () => {
    await signOut(auth);
    toast.success("Çıkış yapıldı");
    navigate("/");
  };

  return (
    <nav className="sticky top-0 z-50 flex min-h-14 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-indigo-500/20 bg-slate-900 px-4 py-2 shadow-lg sm:min-h-16 sm:px-6">
      <Link
        to="/"
        style={{ textDecoration: "none" }}
        className="shrink-0 text-lg font-bold tracking-wide text-indigo-400 transition-colors hover:text-indigo-300 sm:text-xl"
      >
        Smart Cloud ☁️
      </Link>

      <div className="order-3 mt-2 flex w-full flex-wrap items-center justify-between text-sm sm:mt-0 sm:order-2 sm:flex-1 sm:px-20 lg:px-28 sm:text-base">
        <Link to="/upload" style={{ textDecoration: "none" }} className="rounded-lg px-4 py-2 font-semibold text-emerald-400 transition-all hover:bg-emerald-500/10 hover:text-emerald-300">
          Dosya yükleme
        </Link>
        <Link to="/my-files" style={{ textDecoration: "none" }} className="rounded-lg px-4 py-2 font-semibold text-sky-400 transition-all hover:bg-sky-500/10 hover:text-sky-300">
          Dosyalarım
        </Link>
        <Link to="/analysis" style={{ textDecoration: "none" }} className="rounded-lg px-4 py-2 font-semibold text-fuchsia-400 transition-all hover:bg-fuchsia-500/10 hover:text-fuchsia-300">
          Analiz
        </Link>
      </div>

      <div className="order-2 ml-auto flex shrink-0 items-center sm:order-3 sm:ml-0">
        {user ? (
          <button
            type="button"
            onClick={logout}
            className="btn-danger"
          >
            Çıkış Yap
          </button>
        ) : (
          <Link 
            to="/auth" 
            style={{ textDecoration: "none" }}
            className="btn-primary"
          >
            Giriş Yap
          </Link>
        )}
      </div>
    </nav>
  );
}

export default Navbar;