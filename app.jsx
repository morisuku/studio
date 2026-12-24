// トップページ全体の組み立て。編集後は `npm run build` で app.js と index.html を作り直す。
function App() {
  // スクロールに合わせた表示アニメーション
  React.useEffect(() => {
    const io = new IntersectionObserver((entries) => {
      entries.forEach(e => { if (e.isIntersecting) e.target.classList.add("in"); });
    }, { threshold: 0.12 });
    document.querySelectorAll(".reveal").forEach(el => io.observe(el));
    return () => io.disconnect();
  }, []);

  return (
    <>
      <Nav />
      <main>
        <Hero />
        <div className="reveal"><BoothShowcase /></div>
        <div className="reveal"><Pricing /></div>
        <div className="reveal"><Booking /></div>
        <div className="reveal"><Flow /></div>
        <div className="reveal"><FAQ /></div>
        <div className="reveal"><GuideTeaser /></div>
        <div className="reveal"><Access /></div>
        <div className="reveal"><SNS /></div>
      </main>
      <Footer />
    </>
  );
}
window.App = App;
