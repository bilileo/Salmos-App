import { ImageResponse } from 'next/og';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const size = Number(searchParams.get('size')) === 512 ? 512 : 192;

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          backgroundColor: '#0a0a0a',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: size * 0.22,
          border: `${Math.max(4, Math.round(size * 0.03))}px solid #10b981`,
        }}
      >
        <div
          style={{
            width: size * 0.16,
            height: size * 0.16,
            borderRadius: '9999px',
            backgroundColor: '#10b981',
            marginBottom: size * 0.06,
          }}
        />
        <div
          style={{
            color: '#ffffff',
            fontSize: size * 0.22,
            fontWeight: 800,
            letterSpacing: '-0.03em',
          }}
        >
          LGC
        </div>
      </div>
    ),
    { width: size, height: size }
  );
}