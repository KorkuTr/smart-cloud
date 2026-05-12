import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getStorage } from "firebase/storage";

const firebaseConfig = {
  apiKey: "AIzaSyCFzdDuPwqzX4aKDBbK16Yo3PzY3_PBs7c",
  authDomain: "smart-cloud-452ea.firebaseapp.com",
  projectId: "smart-cloud-452ea",
  storageBucket: "smart-cloud-452ea.firebasestorage.app",
  messagingSenderId: "749705901020",
  appId: "1:749705901020:web:f07d262bc258d53ec95519"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

export const storage = getStorage(app);