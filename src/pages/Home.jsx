import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { auth } from "../firebase/firebase";
import { onAuthStateChanged } from "firebase/auth";

function Home() {
  const [user, setUser] = useState(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => setUser(u));
    return () => unsubscribe();
  }, []);

  return (
    <div className="flex flex-col items-center justify-center min-h-[calc(100vh-4rem)] p-6 text-center">
      
      {/* Giriş yapmış kullanıcıyı selamlama */}
      {user && (
        <div className="mb-8 px-6 py-2 bg-slate-800/50 border border-slate-700 rounded-full inline-block">
          <span className="text-slate-300"> Hoşgeldin </span>
          <span className="text-indigo-400 font-bold">{user.email || user.displayName}</span> 
        </div>
      )}

      {/* Proje Tanıtım (Hero) Alanı */}
      <h1 className="text-5xl md:text-7xl font-extrabold text-white mb-6 tracking-tight">
        Akıllı Depolama, <br className="hidden md:block"/>
        <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 to-violet-500">
          Sınırsız Özgürlük.
        </span>
      </h1>
      
      <p className="text-lg md:text-xl text-slate-400 max-w-2xl mb-10 leading-relaxed">
        Smart Cloud, yapay zeka destekli altyapısı sayesinde yüklediğiniz dosyaları 
        otomatik olarak tanır, sınıflandırır ve güvenle depolar. Dağınık dosyalara son verin.
      </p>

      <div className="flex gap-4">
        <Link 
          to="/upload" 
          className="btn-primary px-8 py-4 text-lg"
          style={{ textDecoration: "none" }}
        >
          Hemen Başla
        </Link>
        
        {!user && (
          <Link 
            to="/auth" 
            className="btn-outline px-8 py-4 text-lg"
            style={{ textDecoration: "none" }}
          >
            Sisteme Katıl
          </Link>
        )}
      </div>

    </div>
  );
}

export default Home;