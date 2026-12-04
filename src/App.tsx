import { useState, useEffect } from 'react';
import { supabase } from './supabase';
import type { Utilizador, Evento, Atleta } from './types';

import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import AvaliacaoEvento from './pages/AvaliacaoEvento';
import Admin from './pages/Admin';
import Relatorio from './pages/Relatorio';
import GrelhaNotas from './pages/GrelhaNotas';
import PainelAtleta from './pages/PainelAtleta';
import Diplomas from './pages/Diplomas';
import QuadroTatico from './pages/QuadroTatico';

type ViewState =
  | 'login'
  | 'dashboard'
  | 'admin'
  | 'evento'
  | 'relatorio'
  | 'atleta'
  | 'grelha'
  | 'diplomas'
  | 'tatica';

export default function App() {
  const [user, setUser] = useState<Utilizador | null>(() => {
    const salvo = sessionStorage.getItem('clube_user');
    try { return salvo ? JSON.parse(salvo) : null; } catch { return null; }
  });

  const [eventoSelecionado, setEventoSelecionado] = useState<Evento | null>(() => {
    const salvo = sessionStorage.getItem('clube_evento');
    try { return salvo ? JSON.parse(salvo) : null; } catch { return null; }
  });

  const [view, setView] = useState<ViewState>(() => {
    const utilizadorSalvo = sessionStorage.getItem('clube_user');
    const viewSalva = sessionStorage.getItem('clube_view') as ViewState;
    const eventoSalvo = sessionStorage.getItem('clube_evento');

    if (!utilizadorSalvo) return 'login';

    try {
      const u = JSON.parse(utilizadorSalvo);
      if (u.perfil === 'atleta') return 'atleta';
    } catch {}

    if (viewSalva === 'evento' && eventoSalvo) return 'evento';
    if (['dashboard', 'admin', 'relatorio', 'grelha', 'diplomas', 'tatica'].includes(viewSalva)) return viewSalva;
    return 'dashboard';
  });

  const [atletas, setAtletas] = useState<Atleta[]>([]);

  useEffect(() => {
    if (user && user.perfil !== 'atleta') {
      fetchAtletas();
    }
  }, [user]);

  const fetchAtletas = async () => {
    const { data } = await supabase.from('atletas').select('*').order('nome');
    if (data) setAtletas(data as Atleta[]);
  };

  const irParaView = (novaView: ViewState) => {
    setEventoSelecionado(null);
    setView(novaView);
    sessionStorage.setItem('clube_view', novaView);
    sessionStorage.removeItem('clube_evento');
  };

  const irParaDashboard = () => {
    setEventoSelecionado(null);
    setView('dashboard');
    sessionStorage.setItem('clube_view', 'dashboard');
    sessionStorage.removeItem('clube_evento');
  };

  const selecionarEvento = (ev: Evento) => {
    setEventoSelecionado(ev);
    setView('evento');
    sessionStorage.setItem('clube_evento', JSON.stringify(ev));
    sessionStorage.setItem('clube_view', 'evento');
  };

  const loginSucesso = (u: Utilizador) => {
    setUser(u);
    sessionStorage.setItem('clube_user', JSON.stringify(u));

    if (u.perfil === 'atleta') {
      setView('atleta');
      sessionStorage.setItem('clube_view', 'atleta');
    } else {
      setView('dashboard');
      sessionStorage.setItem('clube_view', 'dashboard');
      fetchAtletas();
    }
  };

  const fazerLogout = () => {
    setUser(null);
    setEventoSelecionado(null);
    setView('login');
    sessionStorage.clear();
    localStorage.clear();
  };

  if (!user || view === 'login') {
    return <Login nomeClube="Clube União Desportivo Leverense" onLoginSuccess={loginSucesso} />;
  }

  const btnNavStyle = (ativo: boolean) => ({
    background: ativo ? '#334155' : 'transparent',
    color: 'white',
    border: '1px solid #334155',
    padding: '6px 12px',
    borderRadius: '4px',
    cursor: 'pointer',
    fontSize: '0.85em',
  });

  const podeVerRelatorios = ['admin', 'diretor'].includes(user.perfil) || user.acesso_relatorios;
  const podeVerTatica = user.perfil === 'admin' || user.acesso_tatica;

  return (
    <div style={{ fontFamily: 'system-ui, sans-serif', backgroundColor: '#f8fafc', minHeight: '100vh', fontSize: '0.95em' }}>
      <header className="no-print" style={{ position: 'sticky', top: 0, zIndex: 1000, backgroundColor: '#0f172a', padding: '10px 20px', color: 'white', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '15px', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.3)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
          <img
            src="/logor.png"
            alt="Logo"
            style={{ height: '40px', width: 'auto', objectFit: 'contain' }}
            onError={(e) => (e.currentTarget.style.display = 'none')}
          />
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontWeight: 'bold', fontSize: '1.1em', lineHeight: '1.2', textTransform: 'uppercase' }}>Clube União Desportivo Leverense</span>
            <span style={{ fontSize: '0.85em', color: '#94a3b8' }}>Sub-17 Feminino</span>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <span style={{ fontSize: '0.85em', color: '#cbd5e1', marginRight: '5px' }}>{user.nome.split(' ')[0]}</span>
          {user.perfil !== 'atleta' && (
            <>
              <button onClick={irParaDashboard} style={btnNavStyle(view === 'dashboard')}>Painel</button>
              <button onClick={() => irParaView('grelha')} style={btnNavStyle(view === 'grelha')}>Grelha de Notas</button>
              {podeVerRelatorios && <button onClick={() => irParaView('relatorio')} style={btnNavStyle(view === 'relatorio')}>Relatórios Direção</button>}
              {podeVerTatica && <button onClick={() => irParaView('tatica')} style={btnNavStyle(view === 'tatica')}>Quadro Tático</button>}
              {user.perfil === 'admin' && <button onClick={() => irParaView('diplomas')} style={btnNavStyle(view === 'diplomas')}>Diplomas</button>}
              {user.perfil === 'admin' && <button onClick={() => irParaView('admin')} style={btnNavStyle(view === 'admin')}>Admin</button>}
            </>
          )}
          <button onClick={fazerLogout} style={{ background: '#dc2626', color: 'white', border: 'none', padding: '6px 12px', borderRadius: '4px', cursor: 'pointer', fontSize: '0.85em' }}>Sair</button>
        </div>
      </header>

      <main style={{ maxWidth: view === 'tatica' ? '1250px' : '1000px', margin: '0 auto', padding: '20px' }}>
        {user.perfil === 'atleta' && view === 'atleta' && <PainelAtleta user={user} />}
        {user.perfil !== 'atleta' && view === 'dashboard' && <Dashboard user={user} onSelecionarEvento={selecionarEvento} onAtualizarAtletas={(lista) => setAtletas(lista)} />}
        {user.perfil !== 'atleta' && view === 'grelha' && <GrelhaNotas atletas={atletas} />}
        {user.perfil !== 'atleta' && view === 'evento' && eventoSelecionado && <AvaliacaoEvento evento={eventoSelecionado} user={user} atletas={atletas} onVoltar={irParaDashboard} onMudarEvento={selecionarEvento} />}
        {user.perfil !== 'atleta' && view === 'relatorio' && podeVerRelatorios && <Relatorio atletas={atletas} />}
        {user.perfil !== 'atleta' && view === 'tatica' && podeVerTatica && <QuadroTatico atletas={atletas} />}
        {user.perfil === 'admin' && view === 'diplomas' && <Diplomas />}
        {user.perfil === 'admin' && view === 'admin' && <Admin />}
      </main>
    </div>
  );
}