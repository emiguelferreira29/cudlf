interface DialogoAppProps {
    aberto: boolean;
    titulo: string;
    mensagem: string;
    tipo: 'alerta' | 'confirmacao';
    textoConfirmar?: string;
    corConfirmar?: string;
    onConfirmar: () => void;
    onCancelar?: () => void;
  }
  
  export default function DialogoApp({
    aberto,
    titulo,
    mensagem,
    tipo,
    textoConfirmar = 'OK',
    corConfirmar = '#b91c1c',
    onConfirmar,
    onCancelar,
  }: DialogoAppProps) {
    if (!aberto) return null;
  
    return (
      <div
        style={{
          position: 'fixed',
          inset: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.6)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 10000,
          padding: '20px',
        }}
      >
        <div
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '12px',
            maxWidth: '400px',
            width: '100%',
            boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.25)',
            overflow: 'hidden',
            fontFamily: 'system-ui, sans-serif',
          }}
        >
          <div
            style={{
              backgroundColor: '#b91c1c',
              color: '#ffffff',
              padding: '14px 20px',
              fontWeight: 'bold',
              fontSize: '1em',
            }}
          >
            {titulo}
          </div>
  
          <div
            style={{
              padding: '20px',
              color: '#1e293b',
              fontSize: '0.95em',
              lineHeight: '1.5',
            }}
          >
            {mensagem}
          </div>
  
          <div
            style={{
              padding: '12px 20px 18px',
              display: 'flex',
              justifyContent: 'flex-end',
              gap: '10px',
            }}
          >
            {tipo === 'confirmacao' && (
              <button
                onClick={onCancelar}
                style={{
                  padding: '8px 16px',
                  backgroundColor: '#e2e8f0',
                  color: '#1e293b',
                  border: 'none',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  fontWeight: '600',
                  fontSize: '0.9em',
                }}
              >
                Cancelar
              </button>
            )}
            <button
              onClick={onConfirmar}
              style={{
                padding: '8px 18px',
                backgroundColor: corConfirmar,
                color: '#ffffff',
                border: 'none',
                borderRadius: '6px',
                cursor: 'pointer',
                fontWeight: '600',
                fontSize: '0.9em',
              }}
            >
              {textoConfirmar}
            </button>
          </div>
        </div>
      </div>
    );
  }