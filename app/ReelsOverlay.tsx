export function MarketplaceBottomTabs({
  activeTab,
  onChangeTab,
  forceVisible = false,
}: {
  activeTab: 'products' | 'reels';
  onChangeTab: (tab: 'products' | 'reels') => void;
  forceVisible?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  const touchStartY = useRef<number | null>(null);

  useEffect(() => {
    if (forceVisible) {
      setVisible(true);
      return;
    }

    const checkScrollEnd = () => {
      const doc = document.documentElement;
      const scrollTop = window.scrollY || doc.scrollTop || 0;
      const clientHeight = window.innerHeight || doc.clientHeight || 0;
      const scrollHeight = doc.scrollHeight || 0;
      const atBottom = scrollHeight - (scrollTop + clientHeight) <= 120;

      setVisible(atBottom);
    };

    const onTouchStart = (e: TouchEvent) => {
      touchStartY.current = e.touches[0]?.clientY ?? null;
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (touchStartY.current === null) return;
      const endY = e.changedTouches[0]?.clientY ?? touchStartY.current;
      const deltaY = touchStartY.current - endY; // positive = finger moved up (scroll down)
      const doc = document.documentElement;
      const scrollTop = window.scrollY || doc.scrollTop || 0;
      const clientHeight = window.innerHeight || doc.clientHeight || 0;
      const scrollHeight = doc.scrollHeight || 0;
      const nearBottom = scrollHeight - (scrollTop + clientHeight) <= 180;

      if (nearBottom && deltaY > 24) {
        setVisible(true);
      } else if (deltaY < -40 && !nearBottom) {
        setVisible(false);
      }
      touchStartY.current = null;
    };

    checkScrollEnd();
    window.addEventListener('scroll', checkScrollEnd, { passive: true });
    window.addEventListener('resize', checkScrollEnd, { passive: true });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });

    return () => {
      window.removeEventListener('scroll', checkScrollEnd);
      window.removeEventListener('resize', checkScrollEnd);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchend', onTouchEnd);
    };
  }, [forceVisible]);

  const isShown = forceVisible || visible;

  return (
    <nav
      aria-label="Marketplace sections"
      style={{
        position: 'fixed',
        bottom: 0,
        left: 0,
        right: 0,
        background: activeTab === 'reels' ? 'rgba(15, 27, 45, 0.92)' : SURFACE,
        borderTop:
          activeTab === 'reels'
            ? '1px solid rgba(255,255,255,0.14)'
            : '1px solid #e4dfd2',
        padding: '8px 14px calc(8px + env(safe-area-inset-bottom, 0px))',
        zIndex: 50,
        backdropFilter: activeTab === 'reels' ? 'blur(10px)' : undefined,
        transform: isShown ? 'translateY(0)' : 'translateY(115%)',
        opacity: isShown ? 1 : 0,
        pointerEvents: isShown ? 'auto' : 'none',
        transition: 'transform 220ms ease, opacity 180ms ease',
      }}
    >
      <div
        role="tablist"
        style={{
          maxWidth: 640,
          margin: '0 auto',
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 8,
          background: activeTab === 'reels' ? 'rgba(255,255,255,0.08)' : PAPER,
          padding: 4,
          borderRadius: 999,
          border:
            activeTab === 'reels'
              ? '1px solid rgba(255,255,255,0.14)'
              : '1px solid #e4dfd2',
        }}
      >
        <button
          type="button"
          role="tab"
          aria-label="Products"
          aria-selected={activeTab === 'products'}
          onClick={() => onChangeTab('products')}
          style={{
            height: 40,
            borderRadius: 999,
            border: 'none',
            background: activeTab === 'products' ? INK : 'transparent',
            color: activeTab === 'products' ? SURFACE : '#cbd5e1',
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <ProductsGridIcon size={20} />
        </button>

        <button
          type="button"
          role="tab"
          aria-label="Reels"
          aria-selected={activeTab === 'reels'}
          onClick={() => onChangeTab('reels')}
          style={{
            height: 40,
            borderRadius: 999,
            border: 'none',
            background: activeTab === 'reels' ? SIGNAL : 'transparent',
            color: activeTab === 'reels' ? SURFACE : INK,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <ReelsPlayIcon size={20} />
        </button>
      </div>
    </nav>
  );
}

