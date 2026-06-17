import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import NavBar from "@/components/NavBar";
import Home from "@/pages/Home";
import GameDetail from "@/pages/GameDetail";
import Play from "@/pages/Play";
import Leaderboard from "@/pages/Leaderboard";

export default function App() {
  return (
    <Router>
      <div className="min-h-screen bg-dark-950">
        <NavBar />
        <main className="pt-16">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/game/:id" element={<GameDetail />} />
            <Route path="/play/:id" element={<Play />} />
            <Route path="/leaderboard" element={<Leaderboard />} />
          </Routes>
        </main>
      </div>
    </Router>
  );
}
