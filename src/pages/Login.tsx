import { useState } from 'react';
import { supabase } from '../supabase';
import type { Utilizador } from '../types';

interface LoginProps {
  nomeClube: string;
  onLoginSuccess: (user: Utilizador) => void;
}

export default function Login({ nomeClube, onLoginSuccess }: LoginProps) {
  const [username, setUsername] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [carregando, setCarregando] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErro('');
    setCarregando(true);

    const userLimpo = username.trim().toLowerCase();
    const senhaLimpa = senha.trim();

    const { data, error } = await supabase
      .from('utilizadores')
      .select('*')
      .ilike('username', userLimpo)
      .eq('senha', senhaLimpa)
      .single();

    if (error || !data) {
      setErro('Credenciais inválidas. Verifique o utilizador e a senha.');
      setCarregando(false);
      return;
    }

    await supabase.from('utilizadores').update({ ultimo_login: new Date().toISOString() }).eq('id', data.id);

    setCarregando(false);
    onLoginSuccess(data as Utilizador);
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px',
        background: 'linear-gradient(135deg, #7f1d1d 0%, #b91c1c 100%)',
      }}
    >
      <div
        style={{
          backgroundColor: '#ffffff',
          padding: '32px 25px',
          borderRadius: '14px',
          width: '100%',
          maxWidth: '380px',
          boxShadow: '0 15px 35px rgba(0,0,0,0.35)',
          borderTop: '5px solid #dc2626',
        }}
      >
        <div style={{ textAlign: 'center', marginBottom: '25px' }}>
          <img
            src="/logor.png"
            alt={nomeClube}
            style={{ height: '80px', width: 'auto', objectFit: 'contain', marginBottom: '12px' }}
            onError={(e) => (e.currentTarget.style.display = 'none')}
          />
          <h2 style={{ margin: '0 0 6px 0', color: '#991b1b', fontSize: '1.35em', textTransform: 'uppercase' }}>
            {nomeClube}
          </h2>
          <p style={{ margin: 0, color: '#475569', fontSize: '0.9em', fontWeight: '500' }}>
            Sub-17 Feminino • Inicie sessão
          </p>
        </div>

        {erro && (
          <div style={{ backgroundColor: '#fef2f2', color: '#b91c1c', border: '1px solid #fecaca', padding: '10px', borderRadius: '6px', fontSize: '0.85em', marginBottom: '18px', textAlign: 'center', fontWeight: '600' }}>
            {erro}
          </div>
        )}

        <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
          <div>
            <label style={{ display: 'block', fontSize: '0.85em', color: '#334155', fontWeight: 'bold', marginBottom: '5px' }}>Utilizador</label>
            <input
              type="text"
              placeholder="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              autoCapitalize="none"
              autoCorrect="off"
              style={{ width: '100%', padding: '10px 12px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '0.95em', boxSizing: 'border-box', color: '#0f172a' }}
            />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.85em', color: '#334155', fontWeight: 'bold', marginBottom: '5px' }}>Palavra-passe</label>
            <input
              type="password"
              placeholder="••••••••"
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              required
              style={{ width: '100%', padding: '10px 12px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '0.95em', boxSizing: 'border-box', color: '#0f172a' }}
            />
          </div>
          <button
            type="submit"
            disabled={carregando}
            style={{
              marginTop: '10px',
              width: '100%',
              padding: '12px',
              backgroundColor: '#b91c1c',
              color: '#ffffff',
              border: 'none',
              borderRadius: '6px',
              fontWeight: 'bold',
              fontSize: '1em',
              cursor: carregando ? 'not-allowed' : 'pointer',
              opacity: carregando ? 0.7 : 1,
            }}
          >
            {carregando ? 'A entrar...' : 'Entrar'}
          </button>
        </form>
      </div>
    </div>
  );
}