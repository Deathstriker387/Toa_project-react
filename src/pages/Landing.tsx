import { ArrowRight } from "lucide-react";
import { useNavigate } from "react-router-dom";

export default function Landing() {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen relative overflow-hidden bg-gradient-to-br from-blue-900 via-purple-900 to-indigo-900">
      {/* Animated gradient overlay */}
      <div className="absolute inset-0 bg-gradient-to-tr from-pink-500/20 via-purple-500/20 to-blue-500/20 animate-pulse" />
      
      {/* Glossy orbs */}
      <div className="absolute top-20 left-20 w-72 h-72 bg-gradient-to-br from-blue-400 to-purple-600 rounded-full blur-3xl opacity-30 animate-pulse" />
      <div className="absolute bottom-20 right-20 w-96 h-96 bg-gradient-to-br from-purple-400 to-pink-600 rounded-full blur-3xl opacity-30 animate-pulse" />
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-64 bg-gradient-to-br from-indigo-400 to-blue-600 rounded-full blur-3xl opacity-20 animate-pulse" />

      {/* Content */}
      <div className="relative z-10 flex flex-col items-center justify-center min-h-screen px-6 py-12">
        {/* Glass card */}
        <div className="max-w-4xl w-full bg-white/10 backdrop-blur-xl rounded-3xl shadow-2xl border border-white/20 p-12 space-y-8 animate-fade-in">
          {/* Title */}
          <div className="text-center space-y-4">
            <h1 className="text-5xl md:text-6xl font-bold text-white drop-shadow-2xl">
              Finite Automata
            </h1>
            <h2 className="text-3xl md:text-4xl font-semibold bg-gradient-to-r from-blue-300 via-purple-300 to-pink-300 bg-clip-text text-transparent">
              Visualizer & Simulator
            </h2>
          </div>

          {/* Regular Expression Display */}
          <div className="bg-white/5 backdrop-blur-sm rounded-2xl p-8 border border-white/10 shadow-xl">
            <p className="text-white/70 text-sm font-semibold uppercase tracking-wider mb-3 text-center">
              Regular Expression
            </p>
            <div className="text-center">
              <code className="text-3xl md:text-4xl font-mono font-bold text-white drop-shadow-lg bg-gradient-to-r from-blue-200 via-purple-200 to-pink-200 bg-clip-text text-transparent">
               (a + ab*b + ba*a)*(cb + bc*)a
              </code>
            </div>
          </div>

          {/* Features */}
          <div className="grid md:grid-cols-3 gap-4 text-center">
            <div className="bg-white/5 backdrop-blur-sm rounded-xl p-4 border border-white/10">
              <p className="text-white font-semibold">Thompson's Construction</p>
              <p className="text-white/60 text-sm mt-1">NFA Generation</p>
            </div>
            <div className="bg-white/5 backdrop-blur-sm rounded-xl p-4 border border-white/10">
              <p className="text-white font-semibold">Subset Construction</p>
              <p className="text-white/60 text-sm mt-1">NFA to DFA</p>
            </div>
            <div className="bg-white/5 backdrop-blur-sm rounded-xl p-4 border border-white/10">
              <p className="text-white font-semibold">Table Filling</p>
              <p className="text-white/60 text-sm mt-1">DFA Minimization</p>
            </div>
          </div>

          {/* Team Names */}
          <div className="text-center space-y-3 pt-4">
            <p className="text-white/70 text-sm font-semibold uppercase tracking-wider">
              Presented By
            </p>
            <div className="flex flex-col md:flex-row items-center justify-center gap-4 md:gap-8">
              <div className="bg-gradient-to-br from-blue-500/30 to-purple-500/30 backdrop-blur-sm rounded-xl px-8 py-4 border border-white/20 shadow-lg">
                <p className="text-2xl md:text-3xl font-bold text-white drop-shadow-lg">
                  Shoaib Farooq
                </p>
              </div>
              <div className="hidden md:block text-white/50 text-2xl font-light">&</div>
              <div className="bg-gradient-to-br from-purple-500/30 to-pink-500/30 backdrop-blur-sm rounded-xl px-8 py-4 border border-white/20 shadow-lg">
                <p className="text-2xl md:text-3xl font-bold text-white drop-shadow-lg">
                  Subhan Ahmed
                </p>
              </div>
            </div>
          </div>

          {/* Continue Button */}
          <div className="flex justify-center pt-6">
            <button
              onClick={() => navigate("/visualizer")}
              className="group bg-gradient-to-r from-blue-500 via-purple-500 to-pink-500 hover:from-blue-600 hover:via-purple-600 hover:to-pink-600 text-white font-bold text-lg px-12 py-4 rounded-full shadow-2xl transform transition-all duration-300 hover:scale-105 hover:shadow-purple-500/50 flex items-center gap-3"
            >
              Continue to Visualizer
              <ArrowRight className="w-6 h-6 group-hover:translate-x-1 transition-transform" />
            </button>
          </div>

          {/* Footer */}
          <div className="text-center pt-4">
            <p className="text-white/50 text-sm">
              Theory of Automata & Formal Languages
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
