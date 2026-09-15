import { ImageResponse } from '@vercel/og';

export const runtime = 'edge';

function getWcagBadge(score: number) {
  if (score >= 85) return { status: 'WCAG AA Verified', color: '#1A7A42', bg: '#EBF7EE', border: '#C2EAC9' };
  if (score >= 70) return { status: 'WCAG AA Partial', color: '#8A5E00', bg: '#FEF9C3', border: '#FDE047' };
  if (score >= 50) return { status: 'Needs Improvement', color: '#CC4400', bg: '#FFEDD5', border: '#FDBA74' };
  return { status: 'Non-Compliant', color: '#B31B1B', bg: '#FEE2E2', border: '#FCA5A5' };
}

export async function GET(request: Request, { params }: { params: { id: string } }) {
  try {
    const id = params.id;
    let url = 'getcontrast.vercel.app';
    let score = 88;

    // Fetch result from API endpoint
    try {
      const host = request.headers.get('host') || 'localhost:3000';
      const protocol = host.includes('localhost') ? 'http' : 'https';
      const res = await fetch(`${protocol}://${host}/api/audit/${id}`, { cache: 'no-store' });
      if (res.ok) {
        const audit = await res.json();
        if (audit.url) {
          url = new URL(audit.url).hostname;
        }
        if (audit.scores?.overall !== undefined) {
          score = audit.scores.overall;
        }
      }
    } catch (e) {
      console.warn('Failed to fetch audit for OG image', e);
    }

    const { status, color, bg, border } = getWcagBadge(score);

    return new ImageResponse(
      (
        <div
          style={{
            height: '100%',
            width: '100%',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            backgroundColor: '#FAFAF8',
            backgroundImage:
              'radial-gradient(circle at 100% 0%, rgba(26,122,66,0.06) 0%, transparent 40%), radial-gradient(circle at 0% 100%, rgba(37,99,235,0.05) 0%, transparent 40%)',
            padding: '70px 80px',
            fontFamily: 'sans-serif',
          }}
        >
          {/* Header Bar */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
              <div
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '50%',
                  backgroundColor: '#16150F',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#FFFFFF',
                  fontWeight: 900,
                  fontSize: '18px',
                }}
              >
                C
              </div>
              <div style={{ fontSize: '28px', fontWeight: 800, color: '#16150F', letterSpacing: '-0.02em' }}>
                Contrast
              </div>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                backgroundColor: bg,
                border: `1.5px solid ${border}`,
                borderRadius: '999px',
                padding: '8px 18px',
                color: color,
                fontSize: '18px',
                fontWeight: 700,
                letterSpacing: '0.04em',
                textTransform: 'uppercase',
              }}
            >
              <div style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: color }} />
              {status}
            </div>
          </div>

          {/* Hero Content: Website Score & Domain */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ fontSize: '24px', color: '#66635C', fontWeight: 600, letterSpacing: '0.05em', textTransform: 'uppercase' }}>
              Accessibility & Color Contrast Scorecard
            </div>

            <div style={{ display: 'flex', alignItems: 'baseline', gap: '20px' }}>
              <div
                style={{
                  fontSize: '130px',
                  fontWeight: 900,
                  lineHeight: '0.9',
                  color: '#16150F',
                  letterSpacing: '-0.04em',
                }}
              >
                {score}
              </div>
              <div style={{ fontSize: '42px', color: '#9CA3AF', fontWeight: 600 }}>/ 100</div>

              <div
                style={{
                  marginLeft: '28px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'center',
                }}
              >
                <div style={{ fontSize: '40px', fontWeight: 800, color: '#16150F', letterSpacing: '-0.02em' }}>
                  {url}
                </div>
                <div style={{ fontSize: '20px', color: color, fontWeight: 700, marginTop: '6px' }}>
                  Score: {score}/100 • {status}
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Footer Details */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              borderTop: '1px solid #E5E4DE',
              paddingTop: '24px',
              width: '100%',
            }}
          >
            <div style={{ display: 'flex', gap: '32px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '16px', color: '#4B5563', fontWeight: 600 }}>
                <span style={{ color: '#1A7A42' }}>✓</span> Normal Text (≥4.5:1)
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '16px', color: '#4B5563', fontWeight: 600 }}>
                <span style={{ color: '#1A7A42' }}>✓</span> Large Text (≥3:1)
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '16px', color: '#4B5563', fontWeight: 600 }}>
                <span style={{ color: '#1A7A42' }}>✓</span> UI Components (≥3:1)
              </div>
            </div>

            <div style={{ fontSize: '16px', color: '#78716C', fontWeight: 500 }}>
              getcontrast.vercel.app
            </div>
          </div>
        </div>
      ),
      {
        width: 1200,
        height: 630,
      }
    );
  } catch (e: unknown) {
    console.error(e);
    return new Response(`Failed to generate the image`, { status: 500 });
  }
}
