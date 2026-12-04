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

  // Gestão da seta "Voltar" no telemóvel e no browser
  useEffect(() => {
    if (!user) return;

    // Garante que existe um estado base no histórico ao entrar na app
    if (!window.history.state || !window.history.state.view) {
      window.history.replaceState({ view, evento: eventoSelecionado }, '');
    }

    const handlePopState = (e: PopStateEvent) => {
      if (user.perfil === 'atleta') {
        setView('atleta');
        sessionStorage.setItem('clube_view', 'atleta');
        return;
      }

      const estadoAnterior = e.state as { view?: ViewState; evento?: Evento | null } | null;

      if (estadoAnterior?.view && estadoAnterior.view !== 'login') {
        setView(estadoAnterior.view);
        setEventoSelecionado(estadoAnterior.evento || null);
        sessionStorage.setItem('clube_view', estadoAnterior.view);
        if (estadoAnterior.evento) {
          sessionStorage.setItem('clube_evento', JSON.stringify(estadoAnterior.evento));
        } else {
          sessionStorage.removeItem('clube_evento');
        }
      } else {
        // Se estiver no início do histórico, volta ao Painel em vez de fechar a app
        setView('dashboard');
        setEventoSelecionado(null);
        sessionStorage.setItem('clube_view', 'dashboard');
        sessionStorage.removeItem('clube_evento');
        window.history.pushState({ view: 'dashboard', evento: null }, '');
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [user]);

  const fetchAtletas = async () => {
    const { data } = await supabase.from('atletas').select('*').order('nome');
    if (data) setAtletas(data as Atleta[]);
  };

  const irParaView = (novaView: ViewState) => {
    if (view === novaView && !eventoSelecionado) return;
    setEventoSelecionado(null);
    setView(novaView);
    sessionStorage.setItem('clube_view', novaView);
    sessionStorage.removeItem('clube_evento');
    window.history.pushState({ view: novaView, evento: null }, '');
  };

  const irParaDashboard = () => {
    if (view === 'dashboard' && !eventoSelecionado) return;
    setEventoSelecionado(null);
    setView('dashboard');
    sessionStorage.setItem('clube_view', 'dashboard');
    sessionStorage.removeItem('clube_evento');
    window.history.pushState({ view: 'dashboard', evento: null }, '');
  };

  const selecionarEvento = (ev: Evento) => {
    setEventoSelecionado(ev);
    setView('evento');
    sessionStorage.setItem('clube_evento', JSON.stringify(ev));
    sessionStorage.setItem('clube_view', 'evento');
    window.history.pushState({ view: 'evento', evento: ev }, '');
  };

  const loginSucesso = (u: Utilizador) => {
    setUser(u);
    sessionStorage.setItem('clube_user', JSON.stringify(u));

    if (u.perfil === 'atleta') {
      setView('atleta');
      sessionStorage.setItem('clube_view', 'atleta');
      window.history.replaceState({ view: 'atleta', evento: null }, '');
      window.history.pushState({ view: 'atleta', evento: null }, '');
    } else {
      setView('dashboard');
      sessionStorage.setItem('clube_view', 'dashboard');
      window.history.replaceState({ view: 'dashboard', evento: null }, '');
      window.history.pushState({ view: 'dashboard', evento: null }, '');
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
    background: ativo ? '#ffffff' : 'rgba(255, 255, 255, 0.12)',
    color: ativo ? '#b91c1c' : '#ffffff',
    border: ativo ? '1px solid #ffffff' : '1px solid rgba(255, 255, 255, 0.35)',
    padding: '6px 12px',
    borderRadius: '6px',
    cursor: 'pointer',
    fontSize: '0.85em',
    fontWeight: ativo ? '700' : '500',
  });

  const podeVerRelatorios = ['admin', 'diretor'].includes(user.perfil) || user.acesso_relatorios;
  const podeVerTatica = user.perfil === 'admin' || user.acesso_tatica;

  return (
    <div style={{ fontFamily: 'system-ui, sans-serif', backgroundColor: '#f8fafc', minHeight: '100vh', fontSize: '0.95em' }}>
      <header
        className="no-print"
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 1000,
          background: 'linear-gradient(90deg, #991b1b 0%, #b91c1c 100%)',
          padding: '10px 20px',
          color: '#ffffff',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '15px',
          borderBottom: '3px solid #ffffff',
          boxShadow: '0 4px 10px rgba(153, 27, 27, 0.25)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <img
            src="/logor.png"
            alt="Logo"
            style={{
              height: '42px',
              width: 'auto',
              objectFit: 'contain',
              backgroundColor: '#ffffff',
              borderRadius: '50%',
              padding: '2px',
            }}
            onError={(e) => (e.currentTarget.style.display = 'none')}
          />
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontWeight: 'bold', fontSize: '1.1em', lineHeight: '1.2', textTransform: 'uppercase', color: '#ffffff' }}>
              Clube União Desportivo Leverense
            </span>
            <span style={{ fontSize: '0.85em', color: '#fecaca', fontWeight: '500' }}>Sub-17 Feminino</span>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
          <span style={{ fontSize: '0.85em', color: '#ffffff', fontWeight: '600', marginRight: '6px' }}>
            {user.nome.split(' ')[0]}
          </span>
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
          <button
            onClick={fazerLogout}
            style={{
              background: '#1e293b',
              color: '#ffffff',
              border: '1px solid rgba(255,255,255,0.35)',
              padding: '6px 12px',
              borderRadius: '6px',
              cursor: 'pointer',
              fontSize: '0.85em',
              fontWeight: '600',
            }}
          >
            Sair
          </button>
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