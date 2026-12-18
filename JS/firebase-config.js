import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyCq0kRlvCp2r34X39jvA8XcVntlFI-igFQ",
  authDomain: "ecotechdz-mvp.firebaseapp.com",
  projectId: "ecotechdz-mvp",
  storageBucket: "ecotechdz-mvp.firebasestorage.app",
  messagingSenderId: "774662186359",
  appId: "1:774662186359:web:e7e37a99e7915e9da22d72",
  measurementId: "G-CL6YYQHSG6"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

