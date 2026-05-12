import { Routes, Route } from "react-router-dom";
import Home from "../pages/Home";
import Auth from "../pages/Auth";
import UploadPage from "../pages/UploadPage";
import ProtectedRoute from "../components/ProtectedRoute";
import MyFiles from "../pages/Myfiles";
import Analysis from "../pages/Analysis";

function RouterConfig() {
  return (
    <Routes>
      {/* Herkese Açık Açılış Sayfası */}
      <Route path="/" element={<Home />} />
      <Route path="/auth" element={<Auth />} />

      {/* Sadece Giriş Yapanlara Açık Sayfalar */}
      <Route
        path="/upload"
        element={
          <ProtectedRoute>
            <UploadPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/my-files"
        element={
          <ProtectedRoute>
            <MyFiles />
          </ProtectedRoute>
        }
      />
      <Route
        path="/analysis"
        element={
          <ProtectedRoute>
            <Analysis />
          </ProtectedRoute>
        }
      />
    </Routes>
  );
}

export default RouterConfig;
