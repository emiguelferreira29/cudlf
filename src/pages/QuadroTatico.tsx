import { useState, useEffect, useRef } from 'react';
import { supabase } from '../supabase';
import type { Atleta } from '../types';
import DialogoApp from '../components/DialogoApp';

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

interface EstadoCampo {
  tokens: Token[];
  setas: Seta[];
}

interface PlanoGuardado {
  id: string;
  titulo: string;
  tipo: 'treino' | 'jogo';
  notas?: string;
  dados: {
    tokens?: Token[];
    setas?: Seta[];
    frames?: { tokens: Token[]; setas: Seta[] }[];
    convocadasIds: string[];
    formacao: string;
    tipoCampo: 'inteiro' | 'meio';
  };
  criado_em: string;
}

interface DialogoState {
  aberto: boolean;
  titulo: string;
  mensagem: string;
  tipo: 'alerta' | 'confirmacao';
  textoConfirmar?: string;
  corConfirmar?: string;
  onConfirmar: () => void;
}

const GRUPOS_POSICAO: { chave: string; titulo: string; cor: string }[] = [
  { chave: 'Guarda-Redes', titulo: 'GR', cor: '#d97706' },
  { chave: 'Defesa', titulo: 'Defesas', cor: '#2563eb' },
  { chave: 'Médio', titulo: 'Meio-Campo', cor: '#059669' },
  { chave: 'Avançada', titulo: 'Avançadas', cor: '#dc2626' },
];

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

const criarTokensIniciais = (): Token[] => [
  { id: 'bola_1', tipo: 'bola', label: '⚽', x: 50, y: 50, cor: '#ffffff' },
];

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

  const [tokens, setTokens] = useState<Token[]>(criarTokensIniciais());
  const [setas, setSetas] = useState<Seta[]>([]);
  const [historico, setHistorico] = useState<EstadoCampo[]>([]);

  const [gerandoPDF, setGerandoPDF] = useState(false);
  const [imagemCampoPDF, setImagemCampoPDF] = useState<string>('');

  const [ferramenta, setFerramenta] = useState<'mover' | 'passe' | 'movimento'>('mover');
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [setaTemp, setSetaTemp] = useState<Seta | null>(null);

  const [dialogo, setDialogo] = useState<DialogoState>({
    aberto: false,
    titulo: '',
    mensagem: '',
    tipo: 'alerta',
    onConfirmar: () => {},
  });

  const campoRef = useRef<HTMLDivElement | null>(null);
  const snapshotAntesDragRef = useRef<EstadoCampo | null>(null);
  const moveuDuranteDragRef = useRef<boolean>(false);

  const fecharDialogo = () => setDialogo((prev) => ({ ...prev, aberto: false }));

  const mostrarAlerta = (tituloMsg: string, mensagem: string, cor = '#2563eb') => {
    setDialogo({
      aberto: true,
      titulo: tituloMsg,
      mensagem,
      tipo: 'alerta',
      textoConfirmar: 'OK',
      corConfirmar: cor,
      onConfirmar: fecharDialogo,
    });
  };

  const mostrarConfirmacao = (
    tituloMsg: string,
    mensagem: string,
    acao: () => void,
    textoConfirmar = 'Confirmar',
    corConfirmar = '#dc2626'
  ) => {
    setDialogo({
      aberto: true,
      titulo: tituloMsg,
      mensagem,
      tipo: 'confirmacao',
      textoConfirmar,
      corConfirmar,
      onConfirmar: () => {
        fecharDialogo();
        acao();
      },
    });
  };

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

  useEffect(() => {
    carregarPlanos();
  }, []);

  const registarHistorico = (tAtuais = tokens, sAtuais = setas) => {
    const copia: EstadoCampo = {
      tokens: tAtuais.map((t) => ({ ...t })),
      setas: sAtuais.map((s) => ({ ...s })),
    };
    setHistorico((prev) => [...prev.slice(-29), copia]);
  };

  const desfazer = () => {
    if (historico.length === 0) return;
    const ultimo = historico[historico.length - 1];
    setTokens(ultimo.tokens);
    setSetas(ultimo.setas);
    setHistorico((prev) => prev.slice(0, -1));
  };

  const limparTudo = () => {
    if (tokens.length === 0 && setas.length === 0) return;
    registarHistorico();
    setTokens([]);
    setSetas([]);
  };

  const carregarPlanos = async () => {
    const { data } = await supabase
      .from('planos_taticos')
      .select('*')
      .order('criado_em', { ascending: false });
    if (data) setPlanosGuardados(data as PlanoGuardado[]);
  };

  const guardarPlano = async () => {
    if (!titulo.trim()) {
      return mostrarAlerta('Título em falta', 'Indique um título para o plano antes de guardar.', '#f59e0b');
    }
    setAGuardar(true);

    const payload = {
      titulo: titulo.trim(),
      tipo: modo,
      notas: notas.trim(),
      dados: { tokens, setas, convocadasIds, formacao, tipoCampo },
    };

    if (planoAtualId) {
      const { error } = await supabase.from('planos_taticos').update(payload).eq('id', planoAtualId);
      if (error) mostrarAlerta('Erro ao atualizar', error.message, '#dc2626');
      else mostrarAlerta('Plano Atualizado', 'As alterações ao plano foram guardadas com sucesso.', '#10b981');
    } else {
      const { data, error } = await supabase.from('planos_taticos').insert([payload]).select().single();
      if (error) mostrarAlerta('Erro ao guardar', error.message, '#dc2626');
      else {
        if (data) setPlanoAtualId(data.id);
        mostrarAlerta('Plano Guardado', 'O plano foi guardado com sucesso.', '#10b981');
      }
    }

    setAGuardar(false);
    carregarPlanos();
  };

  const abrirPlano = (plano: PlanoGuardado) => {
    setPlanoAtualId(plano.id);
    setTitulo(plano.titulo);
    setModo(plano.tipo);
    setNotas(plano.notas || '');

    const tokensCarregados = plano.dados.tokens ?? plano.dados.frames?.[0]?.tokens ?? criarTokensIniciais();
    const setasCarregadas = plano.dados.setas ?? plano.dados.frames?.[0]?.setas ?? [];

    setTokens(tokensCarregados);
    setSetas(setasCarregadas);
    setHistorico([]);
    setConvocadasIds(plano.dados.convocadasIds || []);
    const formacaoSalva = plano.dados.formacao?.replace(/^1-/, '') || '2-5-1';
    setFormacao(FORMACOES_F9[formacaoSalva] ? formacaoSalva : '2-5-1');
    setTipoCampo(plano.dados.tipoCampo || 'inteiro');
  };

  const apagarPlano = (id: string) => {
    mostrarConfirmacao(
      'Eliminar Plano',
      'Tem a certeza que pretende eliminar este plano guardado? Esta ação não pode ser desfeita.',
      async () => {
        await supabase.from('planos_taticos').delete().eq('id', id);
        if (planoAtualId === id) novoPlano();
        carregarPlanos();
      },
      'Eliminar',
      '#dc2626'
    );
  };

  const novoPlano = () => {
    setPlanoAtualId(null);
    setTitulo('');
    setNotas('');
    setConvocadasIds([]);
    setTokens(criarTokensIniciais());
    setSetas([]);
    setHistorico([]);
  };

  const gerarDataUrlCampo = (): string => {
    const canvas = document.createElement('canvas');
    const w = 1280;
    const h = 800;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';

    ctx.fillStyle = '#15803d';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    const numStripes = 12;
    const stripeW = w / numStripes;
    for (let i = 0; i < numStripes; i += 2) {
      ctx.fillRect(i * stripeW, 0, stripeW, h);
    }

    const px = (x: number) => (x / 100) * w;
    const py = (y: number) => (y / 100) * h;

    ctx.strokeStyle = 'rgba(255,255,255,0.88)';
    ctx.lineWidth = 3.5;
    ctx.strokeRect(px(2), py(3), px(96), py(94));

    if (tipoCampo === 'inteiro') {
      ctx.beginPath();
      ctx.moveTo(px(50), py(3));
      ctx.lineTo(px(50), py(97));
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(px(50), py(50), py(11), 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(px(50), py(50), 5, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeRect(px(2), py(24), px(14), py(52));
      ctx.strokeRect(px(2), py(37), px(5), py(26));
      ctx.strokeRect(px(84), py(24), px(14), py(52));
      ctx.strokeRect(px(93), py(37), px(5), py(26));
    } else {
      ctx.strokeRect(px(68), py(18), px(30), py(64));
      ctx.strokeRect(px(88), py(34), px(10), py(32));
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
      const headLen = 15;

      ctx.save();
      ctx.strokeStyle = s.estilo === 'passe' ? '#fde047' : '#ffffff';
      ctx.fillStyle = s.estilo === 'passe' ? '#fde047' : '#ffffff';
      ctx.lineWidth = 4.5;
      if (s.estilo === 'movimento') ctx.setLineDash([12, 9]);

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
        ctx.arc(cx, cy, 13, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#0f172a';
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(cx, cy, 5, 0, Math.PI * 2);
        ctx.fillStyle = '#0f172a';
        ctx.fill();
      } else if (t.tipo === 'cone') {
        ctx.beginPath();
        ctx.moveTo(cx, cy - 14);
        ctx.lineTo(cx - 13, cy + 12);
        ctx.lineTo(cx + 13, cy + 12);
        ctx.closePath();
        ctx.fillStyle = '#f97316';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(cx, cy, 22, 0, Math.PI * 2);
        ctx.fillStyle = t.cor;
        ctx.fill();
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 17px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(t.label, cx, cy + 1);

        if (t.nome) {
          ctx.font = '600 14px system-ui, sans-serif';
          const textW = ctx.measureText(t.nome).width;
          const padX = 8;
          ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
          ctx.fillRect(cx - textW / 2 - padX, cy + 25, textW + padX * 2, 22);
          ctx.fillStyle = '#ffffff';
          ctx.fillText(t.nome, cx, cy + 36);
        }
      }
    });

    return canvas.toDataURL('image/jpeg', 0.95);
  };

  const exportarJPG = () => {
    const dataUrl = gerarDataUrlCampo();
    if (!dataUrl) return;
    const a = document.createElement('a');
    const nomeFicheiro = (titulo.trim() || 'Equipa_Titular_Sub17').replace(/[^a-zA-Z0-9_-]/g, '_');
    a.href = dataUrl;
    a.download = `${nomeFicheiro}.jpg`;
    a.click();
  };

  const exportarPDF = () => {
    const dataUrl = gerarDataUrlCampo();
    if (!dataUrl) return;
    setImagemCampoPDF(dataUrl);
    setGerandoPDF(true);

    setTimeout(() => {
      const elemento = document.getElementById('area-pdf-tatico');
      if (!elemento) {
        setGerandoPDF(false);
        return;
      }

      const nomeFicheiro = (titulo.trim() || 'Plano_Tatico_Sub17').replace(/[^a-zA-Z0-9_-]/g, '_');
      const opcoes = {
        margin: 6,
        filename: `${nomeFicheiro}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'landscape' },
      };

      const executarDownload = () => {
        (window as any)
          .html2pdf()
          .set(opcoes)
          .from(elemento)
          .save()
          .then(() => setGerandoPDF(false));
      };

      if (!(window as any).html2pdf) {
        const script = document.createElement('script');
        script.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js';
        script.onload = executarDownload;
        document.body.appendChild(script);
      } else {
        executarDownload();
      }
    }, 200);
  };

  const obterPosicaoLivre = (atleta: Atleta, tokensAtuais: Token[]) => {
    const coords = FORMACOES_F9[formacao] || FORMACOES_F9['2-5-1'];
    const atletasNoCampo = tokensAtuais.filter((t) => t.tipo === 'atleta');

    const slotOcupado = (slot: { x: number; y: number }) =>
      atletasNoCampo.some((t) => Math.hypot(t.x - slot.x, t.y - slot.y) < 6);

    if (atleta.posicao === 'Guarda-Redes') {
      return coords[0];
    }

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

  const atletasEmCampoIds = tokens
    .filter((t) => t.tipo === 'atleta' && t.atletaId)
    .map((t) => t.atletaId as string);

  const toggleConvocada = (atleta: Atleta) => {
    const jaConvocada = convocadasIds.includes(atleta.id);
    if (jaConvocada) {
      setConvocadasIds(convocadasIds.filter((id) => id !== atleta.id));
      if (atletasEmCampoIds.includes(atleta.id)) {
        registarHistorico();
        setTokens((prev) => prev.filter((t) => t.atletaId !== atleta.id));
      }
    } else {
      if (modo === 'jogo' && convocadasIds.length >= 16) {
        return mostrarAlerta('Limite de Convocatória', 'O limite máximo é de 16 atletas convocadas por jogo.', '#f59e0b');
      }
      setConvocadasIds([...convocadasIds, atleta.id]);

      if (modo === 'jogo' && atletasEmCampoIds.length < 9 && !atletasEmCampoIds.includes(atleta.id)) {
        registarHistorico();
        setTokens((prev) => [...prev, criarTokenAtleta(atleta, prev)]);
      }
    }
  };

  const adicionarAtletaAoCampo = (atleta: Atleta) => {
    if (atletasEmCampoIds.includes(atleta.id)) return;
    if (modo === 'jogo' && atletasEmCampoIds.length >= 9) {
      return mostrarAlerta('Equipa Titular Completa', 'No Futebol de 9 só podem estar 9 atletas em campo. Retire uma atleta primeiro.', '#f59e0b');
    }
    registarHistorico();
    setTokens((prev) => [...prev, criarTokenAtleta(atleta, prev)]);
  };

  const removerTokenDoCampo = (tokenId: string) => {
    registarHistorico();
    setTokens((prev) => prev.filter((t) => t.id !== tokenId));
  };

  const aplicarFormacaoF9 = (nomeFormacao: string) => {
    setFormacao(nomeFormacao);
    const coords = FORMACOES_F9[nomeFormacao];
    if (!coords) return;

    const atletasNoCampo = atletasOrdenadas.filter((a) => atletasEmCampoIds.includes(a.id));
    if (atletasNoCampo.length === 0) return;

    const gr = atletasNoCampo.find((a) => a.posicao === 'Guarda-Redes');
    const restantes = atletasNoCampo.filter((a) => a.id !== gr?.id);
    const ordenadas = gr ? [gr, ...restantes] : atletasNoCampo;

    const novosTokensAtletas: Token[] = ordenadas.map((a, idx) => {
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

    registarHistorico();
    setTokens((prev) => {
      const outrosTokens = prev.filter((t) => t.tipo !== 'atleta');
      return [...outrosTokens, ...novosTokensAtletas];
    });
  };

  const adicionarElemento = (tipo: 'adversario' | 'bola' | 'cone') => {
    const id = `${tipo}_${Date.now()}`;
    const countAdv = tokens.filter((t) => t.tipo === 'adversario').length;
    const novoToken: Token =
      tipo === 'adversario'
        ? { id, tipo, label: `A${countAdv + 1}`, x: 65, y: 50, cor: '#2563eb' }
        : tipo === 'bola'
        ? { id, tipo, label: '⚽', x: 50, y: 50, cor: '#ffffff' }
        : { id, tipo, label: '🔺', x: 50, y: 35, cor: '#f97316' };

    registarHistorico();
    setTokens((prev) => [...prev, novoToken]);
  };

  const limparSetas = () => {
    if (setas.length === 0) return;
    registarHistorico();
    setSetas([]);
  };

  const obterCoordenadasCampo = (clientX: number, clientY: number) => {
    if (!campoRef.current) return { x: 50, y: 50 };
    const rect = campoRef.current.getBoundingClientRect();
    const x = Math.max(3, Math.min(97, ((clientX - rect.left) / rect.width) * 100));
    const y = Math.max(4, Math.min(96, ((clientY - rect.top) / rect.height) * 100));
    return { x, y };
  };

  const handleCampoPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (ferramenta === 'mover') return;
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
    if (draggingId) {
      moveuDuranteDragRef.current = true;
      const { x, y } = obterCoordenadasCampo(e.clientX, e.clientY);
      setTokens((prev) => prev.map((t) => (t.id === draggingId ? { ...t, x, y } : t)));
    } else if (setaTemp) {
      const { x, y } = obterCoordenadasCampo(e.clientX, e.clientY);
      setSetaTemp({ ...setaTemp, x2: x, y2: y });
    }
  };

  const handleCampoPointerUp = () => {
    if (draggingId) {
      if (moveuDuranteDragRef.current && snapshotAntesDragRef.current) {
        setHistorico((prev) => [...prev.slice(-29), snapshotAntesDragRef.current!]);
      }
      snapshotAntesDragRef.current = null;
      moveuDuranteDragRef.current = false;
      setDraggingId(null);
    }
    if (setaTemp) {
      const dist = Math.hypot(setaTemp.x2 - setaTemp.x1, setaTemp.y2 - setaTemp.y1);
      if (dist > 3) {
        registarHistorico();
        setSetas((prev) => [...prev, setaTemp]);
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
      <DialogoApp
        aberto={dialogo.aberto}
        titulo={dialogo.titulo}
        mensagem={dialogo.mensagem}
        tipo={dialogo.tipo}
        textoConfirmar={dialogo.textoConfirmar}
        corConfirmar={dialogo.corConfirmar}
        onConfirmar={dialogo.onConfirmar}
        onCancelar={fecharDialogo}
      />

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
            onClick={exportarJPG}
            style={{ padding: '8px 14px', backgroundColor: '#0284c7', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold', fontSize: '0.85em' }}
          >
            🖼️ Guardar JPG
          </button>
          <button
            onClick={exportarPDF}
            disabled={gerandoPDF}
            style={{ padding: '8px 14px', backgroundColor: '#dc2626', color: 'white', border: 'none', borderRadius: '6px', cursor: gerandoPDF ? 'wait' : 'pointer', fontWeight: 'bold', fontSize: '0.85em' }}
          >
            {gerandoPDF ? 'A gerar PDF...' : '📄 Guardar PDF'}
          </button>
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
        <div style={{ gridColumn: 'span 2', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ backgroundColor: 'white', padding: '12px', borderRadius: '8px', boxShadow: '0 1px 3px rgba(0,0,0,0.08)', display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              <button onClick={() => setFerramenta('mover')} style={btnStyle(ferramenta === 'mover')}>✋ Mover</button>
              <button onClick={() => setFerramenta('passe')} style={btnStyle(ferramenta === 'passe', '#eab308')}>➔ Passe</button>
              <button onClick={() => setFerramenta('movimento')} style={btnStyle(ferramenta === 'movimento', '#3b82f6')}>⇢ Movimento</button>
              <button onClick={limparSetas} disabled={setas.length === 0} style={{ ...btnStyle(false), opacity: setas.length === 0 ? 0.5 : 1 }}>Limpar Setas</button>
            </div>

            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
              <button
                onClick={desfazer}
                disabled={historico.length === 0}
                style={{ ...btnStyle(false), opacity: historico.length === 0 ? 0.45 : 1, cursor: historico.length === 0 ? 'not-allowed' : 'pointer' }}
                title="Desfazer última ação"
              >
                ↩️ Desfazer
              </button>
              <button
                onClick={limparTudo}
                disabled={tokens.length === 0 && setas.length === 0}
                style={{ ...btnStyle(false), color: '#dc2626', opacity: tokens.length === 0 && setas.length === 0 ? 0.45 : 1 }}
                title="Limpar todas as peças e setas do campo"
              >
                🧹 Limpar Tudo
              </button>
            </div>
          </div>

          <div style={{ backgroundColor: 'white', padding: '10px 12px', borderRadius: '8px', boxShadow: '0 1px 3px rgba(0,0,0,0.06)', display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              <button onClick={() => setTipoCampo(tipoCampo === 'inteiro' ? 'meio' : 'inteiro')} style={btnStyle(false)}>
                {tipoCampo === 'inteiro' ? '🟩 Campo Inteiro' : '🟩 Meio Campo'}
              </button>
              <button onClick={() => adicionarElemento('bola')} style={btnStyle(false)}>+ ⚽ Bola</button>
              <button onClick={() => adicionarElemento('adversario')} style={btnStyle(false)}>+ 🔵 Adversária</button>
              <button onClick={() => adicionarElemento('cone')} style={btnStyle(false)}>+ 🔺 Cone</button>
            </div>
            <span style={{ fontSize: '0.78em', color: '#94a3b8' }}>
              Duplo clique numa peça para a retirar do campo
            </span>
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

              {setas.map((s) => (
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

            {tokens.map((t) => {
              const isBolaOuCone = t.tipo === 'bola' || t.tipo === 'cone';
              return (
                <div
                  key={t.id}
                  onPointerDown={(e) => {
                    if (ferramenta !== 'mover') return;
                    e.stopPropagation();
                    snapshotAntesDragRef.current = {
                      tokens: tokens.map((tk) => ({ ...tk })),
                      setas: setas.map((st) => ({ ...st })),
                    };
                    moveuDuranteDragRef.current = false;
                    setDraggingId(t.id);
                  }}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    removerTokenDoCampo(t.id);
                  }}
                  title={t.nome ? `${t.nome} (Duplo clique para remover)` : 'Duplo clique para remover'}
                  style={{
                    position: 'absolute',
                    left: `${t.x}%`,
                    top: `${t.y}%`,
                    transform: 'translate(-50%, -50%)',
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
                    {p.dados.formacao ? `Tática ${p.dados.formacao}` : ''}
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

      {/* ÁREA OCULTA PARA GERAÇÃO DO PDF */}
      <div style={{ position: 'fixed', left: '-9999px', top: 0 }}>
        <div
          id="area-pdf-tatico"
          style={{
            width: '280mm',
            backgroundColor: 'white',
            padding: '10px',
            boxSizing: 'border-box',
            fontFamily: 'system-ui, sans-serif',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '2px solid #e2e8f0', paddingBottom: '10px', marginBottom: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <img
                src="/logor.png"
                alt="Logo"
                style={{ height: '42px', width: 'auto', objectFit: 'contain' }}
                onError={(e) => (e.currentTarget.style.display = 'none')}
              />
              <div>
                <h1 style={{ margin: 0, fontSize: '1.2em', color: '#0f172a', textTransform: 'uppercase' }}>Clube União Desportivo Leverense</h1>
                <div style={{ fontSize: '0.9em', color: '#64748b' }}>Sub-17 Feminino • {modo === 'jogo' ? `Plano de Jogo (F9 - ${formacao})` : 'Plano de Treino'}</div>
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontWeight: 'bold', fontSize: '1.1em', color: '#0f172a' }}>{titulo.trim() || (modo === 'jogo' ? 'Equipa Titular e Suplentes' : 'Exercício de Treino')}</div>
              <div style={{ fontSize: '0.85em', color: '#64748b' }}>{new Date().toLocaleDateString('pt-PT')}</div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '16px', alignItems: 'flex-start' }}>
            <div style={{ flex: '1 1 70%' }}>
              {imagemCampoPDF && (
                <img
                  src={imagemCampoPDF}
                  alt="Mapa Tático"
                  style={{ width: '100%', height: 'auto', borderRadius: '8px', border: '2px solid #14532d', display: 'block' }}
                />
              )}
            </div>

            <div style={{ flex: '0 0 28%', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {modo === 'jogo' && (
                <div style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '12px' }}>
                  <h3 style={{ margin: '0 0 8px 0', fontSize: '1em', color: '#0f172a', borderBottom: '1px solid #cbd5e1', paddingBottom: '6px' }}>
                    🪑 Suplentes ({bancoSuplentes.length})
                  </h3>
                  {bancoSuplentes.length === 0 ? (
                    <div style={{ fontSize: '0.85em', color: '#94a3b8' }}>Sem suplentes selecionadas.</div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      {bancoSuplentes.map((a) => (
                        <div key={a.id} style={{ fontSize: '0.9em', color: '#1e293b', display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #f1f5f9', paddingBottom: '4px' }}>
                          <span><strong>{a.numero ? `${a.numero} - ` : ''}</strong>{a.nome}</span>
                          <span style={{ fontSize: '0.8em', color: '#64748b' }}>{a.posicao}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {notas.trim() && (
                <div style={{ backgroundColor: '#fffbeb', border: '1px solid #fde68a', borderRadius: '8px', padding: '12px' }}>
                  <h3 style={{ margin: '0 0 6px 0', fontSize: '0.95em', color: '#92400e' }}>📝 Notas / Objetivos</h3>
                  <p style={{ margin: 0, fontSize: '0.85em', color: '#78350f', whiteSpace: 'pre-wrap', lineHeight: '1.4' }}>{notas}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}