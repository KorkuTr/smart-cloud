import './App.css';
import RouterConfig from './config/RouterConfig';
import Navbar from './components/Navbar';
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import { useLocation } from 'react-router-dom';

function App() {
  const location = useLocation();

  return (
    <div className="min-h-screen bg-slate-950">
      {/* Eğer auth sayfasındaysak Navbar'ı gizle, diğer her yerde göster */}
      {location.pathname !== '/auth' && <Navbar />}
      
      <RouterConfig />
      <ToastContainer position="top-right" autoClose={2500} theme="dark" />
    </div>
  )
}

export default App;