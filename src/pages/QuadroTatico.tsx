import { useState, useEffect, useRef } from 'react';
import { supabase } from '../supabase';
import type { Atleta } from '../types';

interface QuadroTaticoProps {
  atletas: Atleta[];
}

interface Token {
  id: string;
  tipo: 'atleta' | 'adversario' | 'bola' | 'cone';
  label: string;
  nome?: string;
  atletaId?: string;
  x: number;
  y: number;
  cor: string;
}

interface Seta {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  estilo: 'passe' | 'movimento';
}

interface Frame {
  id: string;
  descricao: string;
  tokens: Token[];
  setas: Seta[];
}

interface PlanoGuardado {
  id: string;
  titulo: string;
  tipo: 'treino' | 'jogo';
  notas?: string;
  dados: {
    frames: Frame[];
    convocadasIds: string[];
    formacao: string;
    tipoCampo: 'inteiro' | 'meio';
  };
  criado_em: string;
}

const GRUPOS_POSICAO: { chave: string; titulo: string; cor: string }[] = [
  { chave: 'Guarda-Redes', titulo: 'GR', cor: '#d97706' },
  { chave: 'Defesa', titulo: 'Defesas', cor: '#2563eb' },
  { chave: 'Médio', titulo: 'Meio-Campo', cor: '#059669' },
  { chave: 'Avançada', titulo: 'Avançadas', cor: '#dc2626' },
];

// Formações de Futebol de 9 (índice 0 = GR; índices 1..8 = 8 jogadoras de campo)
const FORMACOES_F9: Record<string, { x: number; y: number }[]> = {
  '2-5-1': [
    { x: 8, y: 50 },
    { x: 24, y: 33 }, { x: 24, y: 67 },
    { x: 46, y: 12 }, { x: 44, y: 31 }, { x: 42, y: 50 }, { x: 44, y: 69 }, { x: 46, y: 88 },
    { x: 72, y: 50 },
  ],
  '3-3-2': [
    { x: 8, y: 50 },
    { x: 24, y: 20 }, { x: 22, y: 50 }, { x: 24, y: 80 },
    { x: 47, y: 20 }, { x: 45, y: 50 }, { x: 47, y: 80 },
    { x: 70, y: 34 }, { x: 70, y: 66 },
  ],
  '3-4-1': [
    { x: 8, y: 50 },
    { x: 24, y: 20 }, { x: 22, y: 50 }, { x: 24, y: 80 },
    { x: 46, y: 15 }, { x: 44, y: 38 }, { x: 44, y: 62 }, { x: 46, y: 85 },
    { x: 72, y: 50 },
  ],
  '2-4-2': [
    { x: 8, y: 50 },
    { x: 23, y: 34 }, { x: 23, y: 66 },
    { x: 46, y: 15 }, { x: 44, y: 38 }, { x: 44, y: 62 }, { x: 46, y: 85 },
    { x: 70, y: 34 }, { x: 70, y: 66 },
  ],
  '3-2-3': [
    { x: 8, y: 50 },
    { x: 24, y: 20 }, { x: 22, y: 50 }, { x: 24, y: 80 },
    { x: 45, y: 35 }, { x: 45, y: 65 },
    { x: 68, y: 20 }, { x: 72, y: 50 }, { x: 68, y: 80 },
  ],
};

const criarFrameInicial = (): Frame => ({
  id: 'frame_1',
  descricao: 'Posição Inicial',
  tokens: [
    { id: 'bola_1', tipo: 'bola', label: '⚽', x: 50, y: 50, cor: '#ffffff' }
  ],
  setas: [],
});

const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

export default function QuadroTatico({ atletas }: QuadroTaticoProps) {
  const [modo, setModo] = useState<'treino' | 'jogo'>('jogo');
  const [tipoCampo, setTipoCampo] = useState<'inteiro' | 'meio'>('inteiro');
  const [formacao, setFormacao] = useState<string>('2-5-1');
  const [titulo, setTitulo] = useState<string>('');
  const [notas, setNotas] = useState<string>('');
  const [planoAtualId, setPlanoAtualId] = useState<string | null>(null);
  const [planosGuardados, setPlanosGuardados] = useState<PlanoGuardado[]>([]);
  const [aGuardar, setAGuardar] = useState(false);

  const [convocadasIds, setConvocadasIds] = useState<string[]>([]);

  const [frames, setFrames] = useState<Frame[]>([criarFrameInicial()]);
  const [frameIndex, setFrameIndex] = useState<number>(0);
  const [aReproduzir, setAReproduzir] = useState<boolean>(false);
  const [aExportarVideo, setAExportarVideo] = useState<boolean>(false);
  const [velocidade, setVelocidade] = useState<number>(1200);

  const [ferramenta, setFerramenta] = useState<'mover' | 'passe' | 'movimento'>('mover');
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [setaTemp, setSetaTemp] = useState<Seta | null>(null);

  const campoRef = useRef<HTMLDivElement | null>(null);

  const atletasOrdenadas = [...atletas].sort((a, b) => {
    const numA = a.numero ?? 999;
    const numB = b.numero ?? 999;
    if (numA !== numB) return numA - numB;
    return a.nome.localeCompare(b.nome, 'pt-PT');
  });

  const gruposAtletas = [
    ...GRUPOS_POSICAO.map((g) => ({
      ...g,
      lista: atletasOrdenadas.filter((a) => a.posicao === g.chave),
    })),
    {
      chave: 'Outras',
      titulo: 'Outras',
      cor: '#64748b',
      lista: atletasOrdenadas.filter(
        (a) => !GRUPOS_POSICAO.some((g) => g.chave === a.posicao)
      ),
    },
  ].filter((g) => g.lista.length > 0);

  const frameAtual = frames[frameIndex] || frames[0];

  useEffect(() => {
    carregarPlanos();
  }, []);

  useEffect(() => {
    if (!aReproduzir) return;
    if (frames.length < 2) {
      setAReproduzir(false);
      return;
    }

    const timer = setInterval(() => {
      setFrameIndex((prev) => (prev + 1) % frames.length);
    }, velocidade);

    return () => clearInterval(timer);
  }, [aReproduzir, frames.length, velocidade]);

  const carregarPlanos = async () => {
    const { data } = await supabase
      .from('planos_taticos')
      .select('*')
      .order('criado_em', { ascending: false });
    if (data) setPlanosGuardados(data as PlanoGuardado[]);
  };

  const guardarPlano = async () => {
    if (!titulo.trim()) return alert('Indique um título para o plano antes de guardar.');
    setAGuardar(true);

    const payload = {
      titulo: titulo.trim(),
      tipo: modo,
      notas: notas.trim(),
      dados: { frames, convocadasIds, formacao, tipoCampo },
    };

    if (planoAtualId) {
      const { error } = await supabase.from('planos_taticos').update(payload).eq('id', planoAtualId);
      if (error) alert('Erro ao atualizar: ' + error.message);
      else alert('Plano atualizado com sucesso!');
    } else {
      const { data, error } = await supabase.from('planos_taticos').insert([payload]).select().single();
      if (error) alert('Erro ao guardar: ' + error.message);
      else {
        if (data) setPlanoAtualId(data.id);
        alert('Plano guardado com sucesso!');
      }
    }

    setAGuardar(false);
    carregarPlanos();
  };

  const abrirPlano = (plano: PlanoGuardado) => {
    setAReproduzir(false);
    setPlanoAtualId(plano.id);
    setTitulo(plano.titulo);
    setModo(plano.tipo);
    setNotas(plano.notas || '');
    setFrames(plano.dados.frames?.length ? plano.dados.frames : [criarFrameInicial()]);
    setConvocadasIds(plano.dados.convocadasIds || []);
    const formacaoSalva = plano.dados.formacao?.replace(/^1-/, '') || '2-5-1';
    setFormacao(FORMACOES_F9[formacaoSalva] ? formacaoSalva : '2-5-1');
    setTipoCampo(plano.dados.tipoCampo || 'inteiro');
    setFrameIndex(0);
  };

  const apagarPlano = async (id: string) => {
    if (!window.confirm('Eliminar este plano guardado?')) return;
    await supabase.from('planos_taticos').delete().eq('id', id);
    if (planoAtualId === id) novoPlano();
    carregarPlanos();
  };

  const novoPlano = () => {
    setAReproduzir(false);
    setPlanoAtualId(null);
    setTitulo('');
    setNotas('');
    setConvocadasIds([]);
    setFrames([criarFrameInicial()]);
    setFrameIndex(0);
  };

  // Calcula a posição ideal no campo consoante a tática e se é Guarda-Redes
  const obterPosicaoLivre = (atleta: Atleta, tokensAtuais: Token[]) => {
    const coords = FORMACOES_F9[formacao] || FORMACOES_F9['2-5-1'];
    const atletasNoCampo = tokensAtuais.filter((t) => t.tipo === 'atleta');

    const slotOcupado = (slot: { x: number; y: number }) =>
      atletasNoCampo.some((t) => Math.hypot(t.x - slot.x, t.y - slot.y) < 6);

    // Se for Guarda-Redes, vai sempre para a baliza (índice 0)
    if (atleta.posicao === 'Guarda-Redes') {
      return coords[0];
    }

    // Para jogadoras de campo, procura a primeira posição livre dos 8 lugares de campo
    const slotLivre = coords.slice(1).find((s) => !slotOcupado(s));
    if (slotLivre) return slotLivre;

    return { x: 50, y: 50 };
  };

  const criarTokenAtleta = (atleta: Atleta, tokensAtuais: Token[]): Token => {
    const pos = obterPosicaoLivre(atleta, tokensAtuais);
    return {
      id: `atl_${atleta.id}`,
      tipo: 'atleta',
      label: atleta.numero ? String(atleta.numero) : atleta.nome.slice(0, 2).toUpperCase(),
      nome: atleta.nome,
      atletaId: atleta.id,
      x: pos.x,
      y: pos.y,
      cor: atleta.posicao === 'Guarda-Redes' ? '#f59e0b' : '#dc2626',
    };
  };

  // --- EXPORTAR ANIMAÇÃO PARA VÍDEO ---
  const desenharCenaNoCanvas = (
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    tokens: Token[],
    setas: Seta[],
    passoNum: number,
    descricaoPasso: string
  ) => {
    const headerH = 56;
    const footerH = 44;
    const fieldY = headerH;
    const fieldH = h - headerH - footerH;

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, headerH);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('CLUBE UNIÃO DESPORTIVO LEVERENSE • SUB-17 FEMININO', 24, headerH / 2);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 18px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(titulo.trim() || (modo === 'jogo' ? 'Plano de Jogo (F9)' : 'Plano de Treino'), w - 24, headerH / 2);

    ctx.fillStyle = '#15803d';
    ctx.fillRect(0, fieldY, w, fieldH);
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    const numStripes = 12;
    const stripeW = w / numStripes;
    for (let i = 0; i < numStripes; i += 2) {
      ctx.fillRect(i * stripeW, fieldY, stripeW, fieldH);
    }

    const px = (x: number) => (x / 100) * w;
    const py = (y: number) => fieldY + (y / 100) * fieldH;

    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 3;
    ctx.strokeRect(px(2), py(3), px(96), (94 / 100) * fieldH);

    if (tipoCampo === 'inteiro') {
      ctx.beginPath();
      ctx.moveTo(px(50), py(3));
      ctx.lineTo(px(50), py(97));
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(px(50), py(50), (11 / 100) * fieldH, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(px(50), py(50), 5, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeRect(px(2), py(24), px(14), (52 / 100) * fieldH);
      ctx.strokeRect(px(2), py(37), px(5), (26 / 100) * fieldH);
      ctx.strokeRect(px(84), py(24), px(14), (52 / 100) * fieldH);
      ctx.strokeRect(px(93), py(37), px(5), (26 / 100) * fieldH);
    } else {
      ctx.strokeRect(px(68), py(18), px(30), (64 / 100) * fieldH);
      ctx.strokeRect(px(88), py(34), px(10), (32 / 100) * fieldH);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(px(78), py(50), 5, 0, Math.PI * 2);
      ctx.fill();
    }

    setas.forEach((s) => {
      const x1 = px(s.x1);
      const y1 = py(s.y1);
      const x2 = px(s.x2);
      const y2 = py(s.y2);
      const angle = Math.atan2(y2 - y1, x2 - x1);
      const headLen = 14;

      ctx.save();
      ctx.strokeStyle = s.estilo === 'passe' ? '#fde047' : '#ffffff';
      ctx.fillStyle = s.estilo === 'passe' ? '#fde047' : '#ffffff';
      ctx.lineWidth = 4;
      if (s.estilo === 'movimento') ctx.setLineDash([10, 8]);

      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - headLen * Math.cos(angle - Math.PI / 6), y2 - headLen * Math.sin(angle - Math.PI / 6));
      ctx.lineTo(x2 - headLen * Math.cos(angle + Math.PI / 6), y2 - headLen * Math.sin(angle + Math.PI / 6));
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    });

    tokens.forEach((t) => {
      const cx = px(t.x);
      const cy = py(t.y);

      if (t.tipo === 'bola') {
        ctx.beginPath();
        ctx.arc(cx, cy, 12, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#0f172a';
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = '#0f172a';
        ctx.fill();
      } else if (t.tipo === 'cone') {
        ctx.beginPath();
        ctx.moveTo(cx, cy - 13);
        ctx.lineTo(cx - 12, cy + 11);
        ctx.lineTo(cx + 12, cy + 11);
        ctx.closePath();
        ctx.fillStyle = '#f97316';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(cx, cy, 20, 0, Math.PI * 2);
        ctx.fillStyle = t.cor;
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 15px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(t.label, cx, cy + 1);

        if (t.nome) {
          ctx.font = '600 13px system-ui, sans-serif';
          const textW = ctx.measureText(t.nome).width;
          const padX = 7;
          ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
          ctx.fillRect(cx - textW / 2 - padX, cy + 23, textW + padX * 2, 20);
          ctx.fillStyle = '#ffffff';
          ctx.fillText(t.nome, cx, cy + 33);
        }
      }
    });

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, h - footerH, w, footerH);
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const textoRodape = `Passo ${passoNum}/${frames.length}${descricaoPasso ? ` — ${descricaoPasso}` : ''}`;
    ctx.fillText(textoRodape, 24, h - footerH / 2);
  };

  const exportarVideo = async () => {
    if (frames.length < 2) {
      return alert('Adicione pelo menos 2 passos para exportar um vídeo com movimentação.');
    }
    if (typeof MediaRecorder === 'undefined') {
      return alert('O seu navegador não suporta gravação de vídeo direta. Experimente no Chrome ou Edge.');
    }

    setAReproduzir(false);
    setAExportarVideo(true);

    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1280;
      canvas.height = 800;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Não foi possível inicializar o canvas.');

      const mimeCandidatos = [
        'video/mp4;codecs=avc1',
        'video/mp4',
        'video/webm;codecs=vp9',
        'video/webm;codecs=vp8',
        'video/webm',
      ];
      const mimeType = mimeCandidatos.find((m) => MediaRecorder.isTypeSupported(m)) || '';
      const extensao = mimeType.includes('mp4') ? 'mp4' : 'webm';

      const stream = canvas.captureStream(30);
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType, videoBitsPerSecond: 4_000_000 } : undefined);
      const chunks: BlobPart[] = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };

      const gravacaoTerminada = new Promise<Blob>((resolve) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType || 'video/webm' }));
      });

      recorder.start();

      const aguardar = (ms: number) => new Promise((r) => setTimeout(r, ms));

      desenharCenaNoCanvas(ctx, canvas.width, canvas.height, frames[0].tokens, frames[0].setas, 1, frames[0].descricao);
      await aguardar(600);

      for (let i = 0; i < frames.length - 1; i++) {
        const origem = frames[i];
        const destino = frames[i + 1];
        const duracao = velocidade;
        const inicio = performance.now();

        await new Promise<void>((resolve) => {
          const animar = (agora: number) => {
            const progressoBruto = Math.min(1, (agora - inicio) / duracao);
            const p = easeInOut(progressoBruto);

            const tokensInterpolados: Token[] = destino.tokens.map((tDest) => {
              const tOrig = origem.tokens.find((t) => t.id === tDest.id);
              if (!tOrig) return tDest;
              return {
                ...tDest,
                x: tOrig.x + (tDest.x - tOrig.x) * p,
                y: tOrig.y + (tDest.y - tOrig.y) * p,
              };
            });

            const setasVisiveis = progressoBruto < 0.7 ? origem.setas : destino.setas;
            const passoVisivel = progressoBruto < 0.5 ? i + 1 : i + 2;
            const descVisivel = progressoBruto < 0.5 ? origem.descricao : destino.descricao;

            desenharCenaNoCanvas(ctx, canvas.width, canvas.height, tokensInterpolados, setasVisiveis, passoVisivel, descVisivel);

            if (progressoBruto < 1) {
              requestAnimationFrame(animar);
            } else {
              resolve();
            }
          };
          requestAnimationFrame(animar);
        });

        await aguardar(400);
      }

      const ultimo = frames[frames.length - 1];
      desenharCenaNoCanvas(ctx, canvas.width, canvas.height, ultimo.tokens, ultimo.setas, frames.length, ultimo.descricao);
      await aguardar(700);

      recorder.stop();
      const blob = await gravacaoTerminada;

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const nomeFicheiro = (titulo.trim() || 'Plano_Tatico_Sub17').replace(/[^a-zA-Z0-9_-]/g, '_');
      a.href = url;
      a.download = `${nomeFicheiro}.${extensao}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (err: any) {
      alert('Erro ao exportar vídeo: ' + (err?.message || err));
    } finally {
      setAExportarVideo(false);
    }
  };

  // --- GESTÃO DE CONVOCATÓRIA (MÁX 16) E TITULARES AUTOMÁTICAS (9) ---
  const atletasEmCampoIds = frameAtual.tokens
    .filter((t) => t.tipo === 'atleta' && t.atletaId)
    .map((t) => t.atletaId as string);

  const toggleConvocada = (atleta: Atleta) => {
    const jaConvocada = convocadasIds.includes(atleta.id);
    if (jaConvocada) {
      setConvocadasIds(convocadasIds.filter((id) => id !== atleta.id));
      setFrames((prev) =>
        prev.map((f) => ({
          ...f,
          tokens: f.tokens.filter((t) => t.atletaId !== atleta.id),
        }))
      );
    } else {
      if (modo === 'jogo' && convocadasIds.length >= 16) {
        return alert('Limite máximo de 16 atletas convocadas por jogo atingido.');
      }
      setConvocadasIds([...convocadasIds, atleta.id]);

      // As primeiras 9 atletas selecionadas entram automaticamente em campo como titulares
      if (modo === 'jogo' && atletasEmCampoIds.length < 9 && !atletasEmCampoIds.includes(atleta.id)) {
        atualizarFrameAtual((f) => {
          const novoToken = criarTokenAtleta(atleta, f.tokens);
          return { ...f, tokens: [...f.tokens, novoToken] };
        });
      }
    }
  };

  const adicionarAtletaAoCampo = (atleta: Atleta) => {
    if (atletasEmCampoIds.includes(atleta.id)) return;
    if (modo === 'jogo' && atletasEmCampoIds.length >= 9) {
      return alert('No Futebol de 9 só podem estar 9 atletas em campo. Retire uma atleta primeiro.');
    }

    atualizarFrameAtual((f) => {
      const novoToken = criarTokenAtleta(atleta, f.tokens);
      return { ...f, tokens: [...f.tokens, novoToken] };
    });
  };

  const removerTokenDoCampo = (tokenId: string) => {
    atualizarFrameAtual((f) => ({
      ...f,
      tokens: f.tokens.filter((t) => t.id !== tokenId),
    }));
  };

  const aplicarFormacaoF9 = (nomeFormacao: string) => {
    setFormacao(nomeFormacao);
    const coords = FORMACOES_F9[nomeFormacao];
    if (!coords) return;

    // Se já houver atletas em campo, reorganiza-as na nova tática; senão usa as convocadas/plantel
    const atletasNoCampo = atletasOrdenadas.filter((a) => atletasEmCampoIds.includes(a.id));
    const listaBase =
      atletasNoCampo.length > 0
        ? atletasNoCampo
        : convocadasIds.length > 0
        ? atletasOrdenadas.filter((a) => convocadasIds.includes(a.id))
        : atletasOrdenadas.slice(0, 9);

    if (listaBase.length === 0) return;

    const gr = listaBase.find((a) => a.posicao === 'Guarda-Redes');
    const restantes = listaBase.filter((a) => a.id !== gr?.id);
    const noveTitulares = gr ? [gr, ...restantes].slice(0, 9) : listaBase.slice(0, 9);

    const novosTokensAtletas: Token[] = noveTitulares.map((a, idx) => {
      const slotIdx = gr ? idx : Math.min(idx + 1, coords.length - 1);
      const isGr = a.posicao === 'Guarda-Redes';
      return {
        id: `atl_${a.id}`,
        tipo: 'atleta',
        label: a.numero ? String(a.numero) : a.nome.slice(0, 2).toUpperCase(),
        nome: a.nome,
        atletaId: a.id,
        x: isGr ? coords[0].x : coords[slotIdx].x,
        y: isGr ? coords[0].y : coords[slotIdx].y,
        cor: isGr ? '#f59e0b' : '#dc2626',
      };
    });

    atualizarFrameAtual((f) => {
      const outrosTokens = f.tokens.filter((t) => t.tipo !== 'atleta');
      return { ...f, tokens: [...outrosTokens, ...novosTokensAtletas] };
    });
  };

  // --- ELEMENTOS DE TREINO ---
  const adicionarElemento = (tipo: 'adversario' | 'bola' | 'cone') => {
    const id = `${tipo}_${Date.now()}`;
    const countAdv = frameAtual.tokens.filter((t) => t.tipo === 'adversario').length;
    const novoToken: Token =
      tipo === 'adversario'
        ? { id, tipo, label: `A${countAdv + 1}`, x: 65, y: 50, cor: '#2563eb' }
        : tipo === 'bola'
        ? { id, tipo, label: '⚽', x: 50, y: 50, cor: '#ffffff' }
        : { id, tipo, label: '🔺', x: 50, y: 35, cor: '#f97316' };

    atualizarFrameAtual((f) => ({ ...f, tokens: [...f.tokens, novoToken] }));
  };

  // --- GESTÃO DE PASSOS ---
  const atualizarFrameAtual = (fn: (f: Frame) => Frame) => {
    setFrames((prev) => prev.map((f, idx) => (idx === frameIndex ? fn(f) : f)));
  };

  const adicionarPasso = () => {
    setAReproduzir(false);
    const novoFrame: Frame = {
      id: `frame_${Date.now()}`,
      descricao: `Passo ${frames.length + 1}`,
      tokens: frameAtual.tokens.map((t) => ({ ...t })),
      setas: [],
    };
    const novaLista = [...frames, novoFrame];
    setFrames(novaLista);
    setFrameIndex(novaLista.length - 1);
  };

  const apagarPassoAtual = () => {
    if (frames.length <= 1) return;
    setAReproduzir(false);
    const novaLista = frames.filter((_, idx) => idx !== frameIndex);
    setFrames(novaLista);
    setFrameIndex(Math.max(0, frameIndex - 1));
  };

  // --- INTERAÇÃO NO CAMPO ---
  const obterCoordenadasCampo = (clientX: number, clientY: number) => {
    if (!campoRef.current) return { x: 50, y: 50 };
    const rect = campoRef.current.getBoundingClientRect();
    const x = Math.max(3, Math.min(97, ((clientX - rect.left) / rect.width) * 100));
    const y = Math.max(4, Math.min(96, ((clientY - rect.top) / rect.height) * 100));
    return { x, y };
  };

  const handleCampoPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (aReproduzir || aExportarVideo || ferramenta === 'mover') return;
    const { x, y } = obterCoordenadasCampo(e.clientX, e.clientY);
    setSetaTemp({
      id: `seta_${Date.now()}`,
      x1: x,
      y1: y,
      x2: x,
      y2: y,
      estilo: ferramenta,
    });
  };

  const handleCampoPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (aReproduzir || aExportarVideo) return;
    if (draggingId) {
      const { x, y } = obterCoordenadasCampo(e.clientX, e.clientY);
      atualizarFrameAtual((f) => ({
        ...f,
        tokens: f.tokens.map((t) => (t.id === draggingId ? { ...t, x, y } : t)),
      }));
    } else if (setaTemp) {
      const { x, y } = obterCoordenadasCampo(e.clientX, e.clientY);
      setSetaTemp({ ...setaTemp, x2: x, y2: y });
    }
  };

  const handleCampoPointerUp = () => {
    if (draggingId) setDraggingId(null);
    if (setaTemp) {
      const dist = Math.hypot(setaTemp.x2 - setaTemp.x1, setaTemp.y2 - setaTemp.y1);
      if (dist > 3) {
        atualizarFrameAtual((f) => ({ ...f, setas: [...f.setas, setaTemp] }));
      }
      setSetaTemp(null);
    }
  };

  const convocadasOrdenadas = atletasOrdenadas.filter((a) => convocadasIds.includes(a.id));
  const bancoSuplentes = convocadasOrdenadas.filter((a) => !atletasEmCampoIds.includes(a.id));

  const btnStyle = (ativo: boolean, corAtiva = '#0f172a') => ({
    padding: '7px 12px',
    borderRadius: '6px',
    border: '1px solid #cbd5e1',
    backgroundColor: ativo ? corAtiva : 'white',
    color: ativo ? 'white' : '#334155',
    cursor: 'pointer',
    fontWeight: '600' as const,
    fontSize: '0.85em',
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* BARRA SUPERIOR */}
      <div style={{ backgroundColor: 'white', padding: '18px', borderRadius: '10px', boxShadow: '0 1px 3px rgba(0,0,0,0.1)', display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          <button onClick={() => setModo('jogo')} style={btnStyle(modo === 'jogo', '#dc2626')}>⚽ Modo Jogo (F9)</button>
          <button onClick={() => setModo('treino')} style={btnStyle(modo === 'treino', '#10b981')}>🏃 Modo Treino</button>
          <input
            type="text"
            placeholder={modo === 'jogo' ? 'Ex: Jogo vs Gondomar (F9)' : 'Ex: Saída de Bola 2-5-1'}
            value={titulo}
            onChange={(e) => setTitulo(e.target.value)}
            style={{ padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', minWidth: '220px', fontSize: '0.9em' }}
          />
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button onClick={novoPlano} style={btnStyle(false)}>+ Novo</button>
          <button
            onClick={guardarPlano}
            disabled={aGuardar}
            style={{ padding: '8px 16px', backgroundColor: '#2563eb', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold', fontSize: '0.85em' }}
          >
            {aGuardar ? 'A guardar...' : '💾 Guardar Plano'}
          </button>
        </div>
      </div>

      {/* CONTEÚDO PRINCIPAL */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '20px', alignItems: 'start' }}>
        
        {/* COLUNA DO CAMPO */}
        <div style={{ gridColumn: 'span 2', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          
          <div style={{ backgroundColor: 'white', padding: '12px', borderRadius: '8px', boxShadow: '0 1px 3px rgba(0,0,0,0.08)', display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              <button onClick={() => setFerramenta('mover')} style={btnStyle(ferramenta === 'mover')}>✋ Mover</button>
              <button onClick={() => setFerramenta('passe')} style={btnStyle(ferramenta === 'passe', '#eab308')}>➔ Passe</button>
              <button onClick={() => setFerramenta('movimento')} style={btnStyle(ferramenta === 'movimento', '#3b82f6')}>⇢ Movimento</button>
              <button onClick={() => atualizarFrameAtual((f) => ({ ...f, setas: [] }))} style={btnStyle(false)}>Limpar Setas</button>
            </div>

            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
              <button onClick={() => setTipoCampo(tipoCampo === 'inteiro' ? 'meio' : 'inteiro')} style={btnStyle(false)}>
                {tipoCampo === 'inteiro' ? '🟩 Campo Inteiro' : '🟩 Meio Campo'}
              </button>
              <button onClick={() => adicionarElemento('bola')} style={btnStyle(false)}>+ ⚽</button>
              <button onClick={() => adicionarElemento('adversario')} style={btnStyle(false)}>+ 🔵 Adv.</button>
              <button onClick={() => adicionarElemento('cone')} style={btnStyle(false)}>+ 🔺 Cone</button>
            </div>
          </div>

          <div
            ref={campoRef}
            onPointerDown={handleCampoPointerDown}
            onPointerMove={handleCampoPointerMove}
            onPointerUp={handleCampoPointerUp}
            onPointerLeave={handleCampoPointerUp}
            style={{
              position: 'relative',
              width: '100%',
              aspectRatio: '16 / 10',
              backgroundColor: '#15803d',
              backgroundImage: 'repeating-linear-gradient(90deg, rgba(255,255,255,0.04) 0px, rgba(255,255,255,0.04) 8%, transparent 8%, transparent 16%)',
              borderRadius: '10px',
              border: '3px solid #14532d',
              overflow: 'hidden',
              userSelect: 'none',
              touchAction: 'none',
              cursor: ferramenta === 'mover' ? 'default' : 'crosshair',
              boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
            }}
          >
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}>
              <defs>
                <marker id="arrow-passe" markerWidth="4" markerHeight="4" refX="3" refY="2" orient="auto">
                  <path d="M0,0 L4,2 L0,4 Z" fill="#fde047" />
                </marker>
                <marker id="arrow-mov" markerWidth="4" markerHeight="4" refX="3" refY="2" orient="auto">
                  <path d="M0,0 L4,2 L0,4 Z" fill="#ffffff" />
                </marker>
              </defs>

              <rect x="2" y="3" width="96" height="94" fill="none" stroke="rgba(255,255,255,0.85)" strokeWidth="0.6" />

              {tipoCampo === 'inteiro' ? (
                <>
                  <line x1="50" y1="3" x2="50" y2="97" stroke="rgba(255,255,255,0.85)" strokeWidth="0.6" />
                  <circle cx="50" cy="50" r="11" fill="none" stroke="rgba(255,255,255,0.85)" strokeWidth="0.6" />
                  <circle cx="50" cy="50" r="0.8" fill="white" />
                  <rect x="2" y="24" width="14" height="52" fill="none" stroke="rgba(255,255,255,0.85)" strokeWidth="0.6" />
                  <rect x="2" y="37" width="5" height="26" fill="none" stroke="rgba(255,255,255,0.85)" strokeWidth="0.6" />
                  <rect x="84" y="24" width="14" height="52" fill="none" stroke="rgba(255,255,255,0.85)" strokeWidth="0.6" />
                  <rect x="93" y="37" width="5" height="26" fill="none" stroke="rgba(255,255,255,0.85)" strokeWidth="0.6" />
                </>
              ) : (
                <>
                  <rect x="68" y="18" width="30" height="64" fill="none" stroke="rgba(255,255,255,0.85)" strokeWidth="0.6" />
                  <rect x="88" y="34" width="10" height="32" fill="none" stroke="rgba(255,255,255,0.85)" strokeWidth="0.6" />
                  <circle cx="78" cy="50" r="0.8" fill="white" />
                </>
              )}

              {frameAtual.setas.map((s) => (
                <line
                  key={s.id}
                  x1={s.x1}
                  y1={s.y1}
                  x2={s.x2}
                  y2={s.y2}
                  stroke={s.estilo === 'passe' ? '#fde047' : '#ffffff'}
                  strokeWidth="0.9"
                  strokeDasharray={s.estilo === 'movimento' ? '2,1.5' : undefined}
                  markerEnd={s.estilo === 'passe' ? 'url(#arrow-passe)' : 'url(#arrow-mov)'}
                />
              ))}

              {setaTemp && (
                <line
                  x1={setaTemp.x1}
                  y1={setaTemp.y1}
                  x2={setaTemp.x2}
                  y2={setaTemp.y2}
                  stroke={setaTemp.estilo === 'passe' ? '#fde047' : '#ffffff'}
                  strokeWidth="0.9"
                  strokeDasharray={setaTemp.estilo === 'movimento' ? '2,1.5' : undefined}
                  markerEnd={setaTemp.estilo === 'passe' ? 'url(#arrow-passe)' : 'url(#arrow-mov)'}
                />
              )}
            </svg>

            {frameAtual.tokens.map((t) => {
              const isBolaOuCone = t.tipo === 'bola' || t.tipo === 'cone';
              return (
                <div
                  key={t.id}
                  onPointerDown={(e) => {
                    if (ferramenta !== 'mover' || aReproduzir || aExportarVideo) return;
                    e.stopPropagation();
                    setDraggingId(t.id);
                  }}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    if (!aReproduzir && !aExportarVideo) removerTokenDoCampo(t.id);
                  }}
                  title={t.nome ? `${t.nome} (Duplo clique para remover)` : 'Duplo clique para remover'}
                  style={{
                    position: 'absolute',
                    left: `${t.x}%`,
                    top: `${t.y}%`,
                    transform: 'translate(-50%, -50%)',
                    transition: aReproduzir ? `left ${velocidade}ms ease-in-out, top ${velocidade}ms ease-in-out` : 'none',
                    cursor: ferramenta === 'mover' ? 'grab' : 'crosshair',
                    zIndex: draggingId === t.id ? 20 : isBolaOuCone ? 12 : 10,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                  }}
                >
                  {isBolaOuCone ? (
                    <span style={{ fontSize: '1.35em', filter: 'drop-shadow(0 2px 2px rgba(0,0,0,0.4))' }}>{t.label}</span>
                  ) : (
                    <>
                      <div
                        style={{
                          width: '32px',
                          height: '32px',
                          borderRadius: '50%',
                          backgroundColor: t.cor,
                          color: 'white',
                          border: '2px solid white',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: 'bold',
                          fontSize: '0.8em',
                          boxShadow: '0 2px 5px rgba(0,0,0,0.4)',
                        }}
                      >
                        {t.label}
                      </div>
                      {t.nome && (
                        <span
                          style={{
                            marginTop: '2px',
                            backgroundColor: 'rgba(15,23,42,0.8)',
                            color: 'white',
                            fontSize: '0.68em',
                            padding: '1px 5px',
                            borderRadius: '4px',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {t.nome}
                        </span>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>

          {/* CONTROLOS DE ANIMAÇÃO + EXPORTAÇÃO DE VÍDEO */}
          <div style={{ backgroundColor: 'white', padding: '14px', borderRadius: '8px', boxShadow: '0 1px 3px rgba(0,0,0,0.08)', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                <button
                  onClick={() => setAReproduzir(!aReproduzir)}
                  disabled={frames.length < 2 || aExportarVideo}
                  style={{
                    padding: '8px 16px',
                    backgroundColor: aReproduzir ? '#ef4444' : '#10b981',
                    color: 'white',
                    border: 'none',
                    borderRadius: '6px',
                    fontWeight: 'bold',
                    cursor: frames.length < 2 || aExportarVideo ? 'not-allowed' : 'pointer',
                    opacity: frames.length < 2 || aExportarVideo ? 0.5 : 1,
                  }}
                >
                  {aReproduzir ? '⏹ Parar' : '▶ Reproduzir'}
                </button>
                <button
                  onClick={exportarVideo}
                  disabled={frames.length < 2 || aExportarVideo}
                  style={{
                    padding: '8px 16px',
                    backgroundColor: '#7c3aed',
                    color: 'white',
                    border: 'none',
                    borderRadius: '6px',
                    fontWeight: 'bold',
                    cursor: frames.length < 2 || aExportarVideo ? 'not-allowed' : 'pointer',
                    opacity: frames.length < 2 || aExportarVideo ? 0.5 : 1,
                  }}
                >
                  {aExportarVideo ? '⏳ A gravar vídeo...' : '🎬 Exportar Vídeo'}
                </button>
                <button onClick={adicionarPasso} disabled={aExportarVideo} style={btnStyle(false)}>+ Adicionar Passo</button>
                {frames.length > 1 && (
                  <button onClick={apagarPassoAtual} disabled={aExportarVideo} style={{ ...btnStyle(false), color: '#dc2626' }}>🗑️ Apagar Passo</button>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85em', color: '#475569' }}>
                <span>Velocidade:</span>
                <select
                  value={velocidade}
                  onChange={(e) => setVelocidade(Number(e.target.value))}
                  disabled={aExportarVideo}
                  style={{ padding: '5px 8px', borderRadius: '4px', border: '1px solid #cbd5e1' }}
                >
                  <option value={2000}>Lenta (2s)</option>
                  <option value={1200}>Normal (1.2s)</option>
                  <option value={700}>Rápida (0.7s)</option>
                </select>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', paddingBottom: '4px' }}>
              {frames.map((f, idx) => (
                <button
                  key={f.id}
                  onClick={() => {
                    setAReproduzir(false);
                    setFrameIndex(idx);
                  }}
                  style={{
                    padding: '6px 12px',
                    borderRadius: '6px',
                    border: idx === frameIndex ? '2px solid #2563eb' : '1px solid #cbd5e1',
                    backgroundColor: idx === frameIndex ? '#eff6ff' : '#f8fafc',
                    color: idx === frameIndex ? '#1d4ed8' : '#475569',
                    fontWeight: 'bold',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                    fontSize: '0.85em',
                  }}
                >
                  Passo {idx + 1}
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
              <span style={{ fontSize: '0.85em', color: '#64748b', whiteSpace: 'nowrap' }}>Nota do Passo {frameIndex + 1}:</span>
              <input
                type="text"
                placeholder="Ex: Lateral abre na linha e médio recebe entrelinhas..."
                value={frameAtual.descricao}
                onChange={(e) => atualizarFrameAtual((f) => ({ ...f, descricao: e.target.value }))}
                style={{ flex: 1, padding: '6px 10px', borderRadius: '4px', border: '1px solid #cbd5e1', fontSize: '0.85em' }}
              />
            </div>
            <div style={{ fontSize: '0.78em', color: '#94a3b8' }}>
              Dica: Arraste as peças no campo. Faça <strong>duplo clique</strong> numa peça para a retirar do campo.
            </div>
          </div>
        </div>

        {/* COLUNA LATERAL */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
          <div style={{ backgroundColor: 'white', padding: '15px', borderRadius: '8px', boxShadow: '0 1px 3px rgba(0,0,0,0.08)' }}>
            <h4 style={{ margin: '0 0 10px 0', color: '#0f172a' }}>📐 Tática Futebol de 9 (sem GR)</h4>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
              {Object.keys(FORMACOES_F9).map((f) => (
                <button key={f} onClick={() => aplicarFormacaoF9(f)} style={btnStyle(formacao === f, '#2563eb')}>
                  {f}
                </button>
              ))}
            </div>
          </div>

          <div style={{ backgroundColor: 'white', padding: '15px', borderRadius: '8px', boxShadow: '0 1px 3px rgba(0,0,0,0.08)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <h4 style={{ margin: 0, color: '#0f172a' }}>
                {modo === 'jogo' ? '📋 Convocatória' : '👥 Plantel'}
              </h4>
              <span style={{ fontSize: '0.8em', fontWeight: 'bold', color: convocadasIds.length === 16 ? '#dc2626' : '#10b981' }}>
                {modo === 'jogo'
                  ? `${convocadasIds.length}/16 • Titulares: ${atletasEmCampoIds.length}/9`
                  : `Em campo: ${atletasEmCampoIds.length}`}
              </span>
            </div>

            {modo === 'jogo' && bancoSuplentes.length > 0 && (
              <div style={{ marginBottom: '12px', padding: '10px', backgroundColor: '#f8fafc', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '0.8em', fontWeight: 'bold', color: '#475569', marginBottom: '6px' }}>
                  🪑 Banco de Suplentes ({bancoSuplentes.length})
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                  {bancoSuplentes.map((a) => (
                    <button
                      key={a.id}
                      onClick={() => adicionarAtletaAoCampo(a)}
                      style={{ padding: '4px 8px', fontSize: '0.78em', backgroundColor: 'white', border: '1px solid #cbd5e1', borderRadius: '4px', cursor: 'pointer', color: '#1e293b' }}
                      title="Colocar em campo"
                    >
                      + {a.numero ? `${a.numero} ` : ''}{a.nome}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* LISTAGEM AGRUPADA POR POSIÇÃO */}
            <div style={{ maxHeight: '340px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '12px', paddingRight: '2px' }}>
              {gruposAtletas.map((grupo) => {
                const convocadasNoGrupo = grupo.lista.filter((a) => convocadasIds.includes(a.id)).length;
                return (
                  <div key={grupo.chave} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        fontSize: '0.78em',
                        fontWeight: 'bold',
                        textTransform: 'uppercase',
                        letterSpacing: '0.4px',
                        color: grupo.cor,
                        borderBottom: `1px solid ${grupo.cor}33`,
                        paddingBottom: '3px',
                      }}
                    >
                      <span>{grupo.titulo}:</span>
                      <span style={{ color: '#64748b', fontWeight: '600' }}>
                        {modo === 'jogo' ? `${convocadasNoGrupo}/${grupo.lista.length}` : grupo.lista.length}
                      </span>
                    </div>

                    {grupo.lista.map((a) => {
                      const convocada = convocadasIds.includes(a.id);
                      const emCampo = atletasEmCampoIds.includes(a.id);
                      return (
                        <div
                          key={a.id}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            padding: '6px 8px',
                            borderRadius: '6px',
                            backgroundColor: emCampo ? '#fef2f2' : convocada ? '#f0fdf4' : '#f8fafc',
                            border: '1px solid #e2e8f0',
                            fontSize: '0.85em',
                          }}
                        >
                          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', flex: 1 }}>
                            {modo === 'jogo' && (
                              <input
                                type="checkbox"
                                checked={convocada}
                                onChange={() => toggleConvocada(a)}
                              />
                            )}
                            <span style={{ fontWeight: '600', color: '#1e293b' }}>
                              {a.numero ? `${a.numero} - ` : ''}{a.nome}
                            </span>
                          </label>
                          {emCampo ? (
                            <button
                              onClick={() => removerTokenDoCampo(`atl_${a.id}`)}
                              style={{ padding: '3px 7px', fontSize: '0.75em', backgroundColor: '#fee2e2', color: '#dc2626', border: 'none', borderRadius: '4px', cursor: 'pointer' }}
                            >
                              Sair
                            </button>
                          ) : (
                            (modo === 'treino' || convocada) && (
                              <button
                                onClick={() => adicionarAtletaAoCampo(a)}
                                style={{ padding: '3px 7px', fontSize: '0.75em', backgroundColor: '#dbeafe', color: '#1d4ed8', border: 'none', borderRadius: '4px', cursor: 'pointer' }}
                              >
                                + Campo
                              </button>
                            )
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>

          <div style={{ backgroundColor: 'white', padding: '15px', borderRadius: '8px', boxShadow: '0 1px 3px rgba(0,0,0,0.08)' }}>
            <h4 style={{ margin: '0 0 8px 0', color: '#0f172a' }}>📝 Notas / Objetivos</h4>
            <textarea
              rows={3}
              placeholder="Objetivos do treino, bolas paradas, pontos-chave..."
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
              style={{ width: '100%', boxSizing: 'border-box', padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85em', fontFamily: 'inherit' }}
            />
          </div>
        </div>
      </div>

      {/* PLANOS GUARDADOS */}
      <div style={{ backgroundColor: 'white', padding: '18px', borderRadius: '10px', boxShadow: '0 1px 3px rgba(0,0,0,0.1)' }}>
        <h3 style={{ margin: '0 0 12px 0', color: '#0f172a' }}>📂 Planos Guardados</h3>
        {planosGuardados.length === 0 ? (
          <p style={{ color: '#94a3b8', fontSize: '0.9em', margin: 0 }}>Ainda não existem treinos ou jogos guardados.</p>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: '10px' }}>
            {planosGuardados.map((p) => (
              <div
                key={p.id}
                style={{
                  padding: '12px',
                  borderRadius: '8px',
                  border: planoAtualId === p.id ? '2px solid #2563eb' : '1px solid #e2e8f0',
                  backgroundColor: '#f8fafc',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.75em', fontWeight: 'bold', padding: '2px 7px', borderRadius: '4px', backgroundColor: p.tipo === 'jogo' ? '#fee2e2' : '#dcfce7', color: p.tipo === 'jogo' ? '#dc2626' : '#15803d' }}>
                    {p.tipo === 'jogo' ? 'JOGO F9' : 'TREINO'}
                  </span>
                  <span style={{ fontSize: '0.75em', color: '#64748b' }}>
                    {p.dados.frames?.length || 1} passo(s)
                  </span>
                </div>
                <div style={{ fontWeight: 'bold', color: '#0f172a', fontSize: '0.95em' }}>{p.titulo}</div>
                <div style={{ display: 'flex', gap: '6px', marginTop: 'auto' }}>
                  <button onClick={() => abrirPlano(p)} style={{ flex: 1, padding: '6px', backgroundColor: '#0f172a', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '0.8em' }}>
                    Abrir
                  </button>
                  <button onClick={() => apagarPlano(p.id)} style={{ padding: '6px 10px', backgroundColor: '#fee2e2', color: '#dc2626', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '0.8em' }}>
                    🗑️
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}