import { BrowserRouter as Router, Routes, Route, Link } from "react-router-dom";
import NavBar from "@/components/NavBar";
import Home from "@/pages/Home";
import GameDetail from "@/pages/GameDetail";
import Play from "@/pages/Play";
import Leaderboard from "@/pages/Leaderboard";

// 404 页面
function NotFound() {
  return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <div className="text-center space-y-4">
        <p className="text-5xl">🕹️</p>
        <p className="font-display font-semibold text-xl text-dark-200">页面不存在</p>
        <Link to="/" className="inline-block text-primary-400 hover:text-primary-300 transition-colors">
          返回首页
        </Link>
      </div>
    </div>
  );
}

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
            <Route path="*" element={<NotFound />} />
          </Routes>
        </main>
      </div>
    </Router>
  );
}
