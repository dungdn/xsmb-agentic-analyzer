import { BarChart3, Bot, Compass, Database, FlaskConical, Hash, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { AnalyticsTab } from './components/AnalyticsTab';
import { DienToan123Tab } from './components/DienToan123Tab';
import { HeuristicsTab } from './components/HeuristicsTab';
import { OverviewTab } from './components/OverviewTab';
import { ResearchAgentTab } from './components/ResearchAgentTab';
import { StatisticalLabTab } from './components/StatisticalLabTab';
import { ThanTai4Tab } from './components/ThanTai4Tab';

type TabKey = 'overview' | 'analytics' | 'stats' | 'heuristics' | 'dt123' | 'tt4' | 'agent';

export function App() {
  const [activeTab, setActiveTab] = useState<TabKey>('overview');

  return (
    <div className="app-shell">
      <header className="header">
        <div>
          <h1>XSMB Research Agent</h1>
          <p className="subtitle">
            Nền tảng nghiên cứu dữ liệu lịch sử, kiểm định tính ngẫu nhiên &amp; AI Research Agent
          </p>
        </div>
        <div className="safety-pill">
          Statistical Auditing Only • Không soi cầu / Không khuyến nghị đặt cược
        </div>
      </header>

      <nav className="tabs">
        <button
          className={`tab-btn ${activeTab === 'overview' ? 'active' : ''}`}
          onClick={() => setActiveTab('overview')}
        >
          <Database size={16} /> Tổng quan &amp; Dữ liệu
        </button>
        <button
          className={`tab-btn ${activeTab === 'analytics' ? 'active' : ''}`}
          onClick={() => setActiveTab('analytics')}
        >
          <BarChart3 size={16} /> Phân phối &amp; Khoảng cách
        </button>
        <button
          className={`tab-btn ${activeTab === 'stats' ? 'active' : ''}`}
          onClick={() => setActiveTab('stats')}
        >
          <FlaskConical size={16} /> Kiểm định Giả thuyết
        </button>
        <button
          className={`tab-btn ${activeTab === 'heuristics' ? 'active' : ''}`}
          onClick={() => setActiveTab('heuristics')}
        >
          <Compass size={16} /> Soi cầu &amp; Backtest (Local)
        </button>
        <button
          className={`tab-btn ${activeTab === 'dt123' ? 'active' : ''}`}
          onClick={() => setActiveTab('dt123')}
        >
          <Hash size={16} /> Điện toán 1-2-3
        </button>
        <button
          className={`tab-btn ${activeTab === 'tt4' ? 'active' : ''}`}
          onClick={() => setActiveTab('tt4')}
        >
          <Sparkles size={16} /> Thần Tài 4
        </button>
        <button
          className={`tab-btn ${activeTab === 'agent' ? 'active' : ''}`}
          onClick={() => setActiveTab('agent')}
        >
          <Bot size={16} /> AI Research Agent
        </button>
      </nav>

      <main>
        {activeTab === 'overview' && <OverviewTab />}
        {activeTab === 'analytics' && <AnalyticsTab />}
        {activeTab === 'stats' && <StatisticalLabTab />}
        {activeTab === 'heuristics' && <HeuristicsTab />}
        {activeTab === 'dt123' && <DienToan123Tab />}
        {activeTab === 'tt4' && <ThanTai4Tab />}
        {activeTab === 'agent' && <ResearchAgentTab />}
      </main>
    </div>
  );
}
