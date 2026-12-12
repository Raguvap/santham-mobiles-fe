import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import {
  ArrowDown, ArrowLeft, ArrowRight, BadgeCheck, Check, ChevronDown, ChevronRight, Clock3, Headphones, LogOut,
  Heart, Menu, Minus, PackageCheck, Plus, Search, ShieldCheck, ShoppingBag, Smartphone, Sparkles,
  Truck, X,
} from 'lucide-react';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const api = axios.create({ baseURL: API_URL, withCredentials: true });
const CartContext = createContext(null);
const CustomerContext = createContext(null);
const NoticeContext = createContext(() => {});
const money = (amount = 0) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount);
const imageFallback = 'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=800&q=85';

function useCart() { return useContext(CartContext); }
function useCustomer() { return useContext(CustomerContext); }
function useNotice() { return useContext(NoticeContext); }
function productPrice(product) { return Number(product.discountPrice ?? product.price ?? 0); }
function getError(error) { return error.response?.data?.message || error.message || 'Something went wrong. Please try again.'; }

function App() {
  const [guestCart, setGuestCart] = useState(() => {
    try { return JSON.parse(localStorage.getItem('santhan-cart') || '[]'); } catch { return []; }
  });
  const [customer, setCustomer] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [serverCart, setServerCart] = useState([]);
  const [cartLoading, setCartLoading] = useState(false);
  const [cartError, setCartError] = useState('');
  const [notice, setNotice] = useState('');
  useEffect(() => { localStorage.setItem('santhan-cart', JSON.stringify(guestCart)); }, [guestCart]);
  useEffect(() => {
    api.get('/auth/customer/me').then(({ data }) => setCustomer(data.customer || data.user || null))
      .catch(() => setCustomer(null)).finally(() => setAuthLoading(false));
  }, []);
  useEffect(() => {
    if (!customer) { setServerCart([]); setCartError(''); return; }
    let active = true;
    setCartLoading(true);
    setCartError('');
    api.get('/cart').then(({ data }) => {
      if (active) {
        setServerCart((data.cart?.items || []).filter((item) => item.product));
        setCartError('');
      }
    }).catch((error) => { if (active) setCartError(getError(error)); })
      .finally(() => { if (active) setCartLoading(false); });
    return () => { active = false; };
  }, [customer]);
  useEffect(() => {
    if (!notice) return undefined;
    const timer = setTimeout(() => setNotice(''), 3200);
    return () => clearTimeout(timer);
  }, [notice]);
  const cart = customer ? serverCart : guestCart;
  const cartValue = useMemo(() => ({
    cart, loading: cartLoading, error: cartError, isServerCart: Boolean(customer),
    async refresh() {
      if (!customer) return;
      setCartLoading(true); setCartError('');
      try {
        const { data } = await api.get('/cart');
        setServerCart((data.cart?.items || []).filter((item) => item.product));
        setCartError('');
      } catch (error) { setCartError(getError(error)); }
      finally { setCartLoading(false); }
    },
    async add(product, quantity = 1) {
      if (!product?._id) return;
      if (customer) {
        const existing = serverCart.find((item) => (item.product?._id || item.product) === product._id);
        const nextQuantity = Math.min((existing?.quantity || 0) + quantity, product.stock);
        if (existing) await api.put(`/cart/${existing._id}`, { quantity: nextQuantity });
        else await api.post('/cart', { productId: product._id, quantity: Math.min(quantity, product.stock) });
        const { data } = await api.get('/cart');
        setServerCart((data.cart?.items || []).filter((item) => item.product));
        setCartError('');
        return;
      }
      setGuestCart((items) => {
        const existing = items.find((item) => item.product._id === product._id);
        if (existing) return items.map((item) => item.product._id === product._id
          ? { ...item, quantity: Math.min(item.quantity + quantity, product.stock) } : item);
        return [...items, { product, quantity: Math.min(quantity, product.stock) }];
      });
    },
    async setQuantity(id, quantity) {
      if (customer) {
        const item = serverCart.find((entry) => entry._id === id);
        if (!item) return;
        if (quantity < 1) await api.delete(`/cart/${id}`);
        else await api.put(`/cart/${id}`, { quantity: Math.min(quantity, item.product.stock) });
        const { data } = await api.get('/cart');
        setServerCart((data.cart?.items || []).filter((entry) => entry.product));
        setCartError('');
        return;
      }
      if (quantity < 1) return setGuestCart((items) => items.filter((item) => item.product._id !== id));
      setGuestCart((items) => items.map((item) => item.product._id === id
        ? { ...item, quantity: Math.min(quantity, item.product.stock) } : item));
    },
    async remove(id) {
      if (customer) {
        await api.delete(`/cart/${id}`);
        setServerCart((items) => items.filter((item) => item._id !== id));
        setCartError('');
      } else setGuestCart((items) => items.filter((item) => item.product._id !== id));
    },
    async clear() {
      if (customer) {
        // Checkout clears the server cart in the same transaction as the order.
        setServerCart([]);
        setCartError('');
      } else setGuestCart([]);
    },
  }), [cart, cartError, cartLoading, customer, serverCart]);
  return (
    <CustomerContext.Provider value={{ customer, setCustomer, authLoading }}>
      <CartContext.Provider value={cartValue}>
       <NoticeContext.Provider value={setNotice}>
        {notice && <div className="toast" role="status"><Check size={17} />{notice}</div>}
        <Routes>
          <Route element={<StoreLayout />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/products" element={<ProductsPage />} />
            <Route path="/products/:id" element={<ProductPage />} />
            <Route path="/categories/:slug" element={<ProductsPage />} />
            <Route path="/cart" element={<CartPage />} />
            <Route path="/checkout" element={<CheckoutPage />} />
            <Route path="/signup" element={<SignupPage />} />
            <Route path="/login" element={<CustomerLoginPage />} />
            <Route path="/customer/products" element={<CustomerGuard><ProductsPage /></CustomerGuard>} />
            <Route path="/customer/products/:id" element={<CustomerGuard><ProductPage /></CustomerGuard>} />
            <Route path="/customer/cart" element={<CustomerGuard><CartPage customerRoute /></CustomerGuard>} />
            <Route path="/customer/checkout" element={<CustomerGuard><CustomerCheckoutPage /></CustomerGuard>} />
            <Route path="/customer/dashboard" element={<CustomerGuard><CustomerDashboard /></CustomerGuard>} />
            <Route path="/customer/orders" element={<CustomerGuard><CustomerOrders /></CustomerGuard>} />
            <Route path="/customer/orders/:id" element={<CustomerGuard><CustomerOrderDetails /></CustomerGuard>} />
            <Route path="/customer/profile" element={<CustomerGuard><CustomerProfile /></CustomerGuard>} />
            <Route path="/order-success" element={<OrderSuccessPage />} />
            <Route path="/track-order" element={<TrackOrderPage />} />
            <Route path="/about" element={<InfoPage page="about" />} />
            <Route path="/contact" element={<InfoPage page="contact" />} />
          </Route>
          <Route path="/admin/login" element={<AdminLoginPage />} />
          <Route path="/admin" element={<AdminGuard />}>
            <Route element={<AdminLayout />}>
              <Route index element={<Navigate to="dashboard" replace />} />
              <Route path="dashboard" element={<AdminDashboard />} />
              <Route path="products" element={<AdminProducts />} />
              <Route path="products/add" element={<AdminProductEditor />} />
              <Route path="products/edit/:id" element={<AdminProductEditor />} />
              <Route path="categories" element={<AdminCategories />} />
              <Route path="orders" element={<AdminOrders />} />
              <Route path="customers" element={<AdminCustomers />} />
              <Route path="settings" element={<AdminSettings />} />
            </Route>
          </Route>
          <Route path="*" element={<NotFound />} />
        </Routes>
      </NoticeContext.Provider>
      </CartContext.Provider>
    </CustomerContext.Provider>
  );
}

function StoreLayout() {
  const { cart } = useCart();
  const { customer, setCustomer } = useCustomer();
  const [shop, setShop] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = useNavigate();
  const notify = useNotice();
  useEffect(() => { api.get('/shop/settings').then(({ data }) => setShop(data.settings)).catch(() => {}); }, []);
  const count = cart.reduce((total, item) => total + item.quantity, 0);
  async function logout() {
    try {
      await api.post('/auth/customer/logout');
      setCustomer(null);
      navigate('/', { replace: true });
    } catch (error) { notify(getError(error)); }
  }
  return (
    <div className="storefront">
      <div className="announcement"><Sparkles size={14} /> Your neighbourhood tech store <span className="announcement-dot">•</span> Here for all your tech needs</div>
      <header className="site-header">
        <div className="header-inner">
          <Link className="brand" to="/" aria-label="Santhan Mobiles home">
            {shop?.logo ? <img className="brand-logo" src={shop.logo} alt="" /> : <span className="brand-mark"><Smartphone size={22} /></span>}
            <span className="brand-copy"><b>{shop?.name || 'Santhan Mobiles'}</b><small>YOUR TECH, OUR CARE</small></span>
          </Link>
          <nav className={`main-nav ${menuOpen ? 'is-open' : ''}`}>
            <NavLink to="/products" onClick={() => setMenuOpen(false)}>Shop all</NavLink><NavLink to="/products?featured=true" onClick={() => setMenuOpen(false)}>Featured</NavLink>
            <NavLink to="/about" onClick={() => setMenuOpen(false)}>Our story</NavLink><NavLink to="/contact" onClick={() => setMenuOpen(false)}>Contact</NavLink>
            <NavLink to="/admin/login" onClick={() => setMenuOpen(false)}>Admin</NavLink>
            {customer && <><NavLink to="/customer/dashboard" onClick={() => setMenuOpen(false)}>My account</NavLink><NavLink to="/customer/orders" onClick={() => setMenuOpen(false)}>Orders</NavLink></>}
          </nav>
          <div className="header-actions">
            <Link className="track-link track-desktop" to="/track-order">Track order</Link>
            {customer ? <Link className="track-link mobile-auth-link" to="/customer/dashboard">{customer.name || 'Account'}</Link> : <Link className="track-link mobile-auth-link" to="/login">Sign in</Link>}
            <Link className="admin-login-button" to="/admin/login"><ShieldCheck size={16} /><span>Admin</span></Link>
            <Link className="cart-button" to={customer ? '/customer/cart' : '/cart'} aria-label={`Cart, ${count} items`}><ShoppingBag size={19} /><span>Cart</span><em>{count}</em></Link>
            {customer && <button className="customer-logout" onClick={logout} aria-label="Sign out"><LogOut size={17} /></button>}
            <button className="icon-button mobile-menu" onClick={() => setMenuOpen(!menuOpen)} aria-label="Toggle navigation">{menuOpen ? <X /> : <Menu />}</button>
          </div>
        </div>
      </header>
      <main><OutletBoundary /></main>
      <StoreFooter shop={shop} />
      {shop?.whatsapp && <a className="whatsapp-float" href={`https://wa.me/${shop.whatsapp.replace(/\D/g, '')}`} target="_blank" rel="noreferrer" aria-label="Chat with us on WhatsApp">Chat with us <span>↗</span></a>}
    </div>
  );
}

function OutletBoundary() {
  return <Outlet />;
}

function StoreFooter({ shop }) {
  return (
    <footer className="site-footer">
      <div className="footer-main wrap">
        <div className="footer-brand">
          <Link className="brand brand-inverse" to="/"><span className="brand-mark"><Smartphone size={22} /></span><span className="brand-copy"><b>{shop?.name || 'Santhan Mobiles'}</b><small>YOUR TECH, OUR CARE</small></span></Link>
          <p>Good tech. Honest advice. A little more care in every connection.</p>
        </div>
        <div><h4>Explore</h4><Link to="/products">All products</Link><Link to="/track-order">Track your order</Link><Link to="/about">About us</Link></div>
        <div><h4>We're here</h4><Link to="/contact">Contact & directions</Link>{shop?.phone && <a href={`tel:${shop.phone}`}>{shop.phone}</a>}<span>{shop?.hours || 'Visit us in store'}</span></div>
        <div><h4>Visit our store</h4><span>{shop?.address || 'Your local destination for phones and accessories.'}</span>{shop?.instagram && <a href={shop.instagram} target="_blank" rel="noreferrer">Instagram ↗</a>}{shop?.facebook && <a href={shop.facebook} target="_blank" rel="noreferrer">Facebook ↗</a>}</div>
      </div>
      <div className="footer-bottom wrap"><span>© {new Date().getFullYear()} {shop?.name || 'Santhan Mobiles'}. All rights reserved.</span><span>Made for the way you connect.</span></div>
    </footer>
  );
}

function SectionHeading({ eyebrow, title, copy, link, linkText = 'Explore all' }) {
  return <div className="section-heading"><div><span className="eyebrow">{eyebrow}</span><h2>{title}</h2>{copy && <p>{copy}</p>}</div>{link && <Link className="text-link" to={link}>{linkText}<ArrowRight size={16} /></Link>}</div>;
}

function ProductCard({ product }) {
  const { add } = useCart();
  const notify = useNotice();
  const location = useLocation();
  const productBase = location.pathname.startsWith('/customer/') ? '/customer/products' : '/products';
  const [adding, setAdding] = useState(false);
  async function addToCart() {
    setAdding(true);
    try { await add(product); notify('Added to your cart'); }
    catch (error) { notify(getError(error)); }
    finally { setAdding(false); }
  }
  return (
    <article className="product-card">
      <Link to={`${productBase}/${product._id}`} className="product-image-wrap">
        {product.images?.[0] ? <img src={product.images[0]} alt={product.name} loading="lazy" /> : <div className="image-placeholder"><Smartphone size={46} /></div>}
        {product.discountPrice != null && product.discountPrice < product.price && <span className="discount-tag">-{Math.round((1 - product.discountPrice / product.price) * 100)}%</span>}
        {product.stock <= 0 && <span className="stock-tag">Sold out</span>}
      </Link>
      <div className="product-info">
        <span className="product-brand">{product.brand || 'Santhan pick'}</span>
        <Link to={`${productBase}/${product._id}`} className="product-title">{product.name}</Link>
        <div className="product-card-bottom"><div><b>{money(productPrice(product))}</b>{product.discountPrice != null && product.discountPrice < product.price && <del>{money(product.price)}</del>}</div>
          <button className="quick-add" disabled={product.stock <= 0 || adding} onClick={addToCart} aria-label={`Add ${product.name} to cart`}><Plus size={17} /></button>
        </div>
      </div>
    </article>
  );
}

function ProductSection({ title, eyebrow, featured, category, sort, onSale, link, copy }) {
  const [products, setProducts] = useState([]);
  const [state, setState] = useState('loading');
  useEffect(() => {
    let active = true;
    api.get('/products', { params: { limit: 4, ...(featured ? { featured: 'true' } : {}), ...(category ? { category } : {}), ...(sort ? { sort } : {}), ...(onSale ? { onSale: 'true' } : {}) } })
      .then(({ data }) => { if (active) { setProducts(data.products || []); setState('ready'); } })
      .catch(() => { if (active) setState('error'); });
    return () => { active = false; };
  }, [featured, category, sort, onSale]);
  return (
    <section className="section wrap">
      <SectionHeading eyebrow={eyebrow} title={title} copy={copy} link={link} />
      {state === 'loading' && <div className="product-grid">{[1, 2, 3, 4].map((n) => <div className="skeleton-card" key={n} />)}</div>}
      {state === 'error' && <p className="inline-error">Products could not be loaded. Please try again in a moment.</p>}
      {state === 'ready' && products.length > 0 && <div className="product-grid">{products.map((product) => <ProductCard key={product._id} product={product} />)}</div>}
      {state === 'ready' && products.length === 0 && <EmptyProducts />}
    </section>
  );
}

function EmptyProducts() {
  return <div className="empty-products"><span className="empty-icon"><ShoppingBag /></span><h3>Good things are on the way</h3><p>Our team is updating the shelves. Check back soon or get in touch for a recommendation.</p><Link className="button button-outline" to="/contact">Talk to our team</Link></div>;
}

function HomePage() {
  const [categories, setCategories] = useState([]);
  const [shop, setShop] = useState(null);
  useEffect(() => {
    api.get('/categories').then(({ data }) => setCategories(data.categories || [])).catch(() => {});
    api.get('/shop/settings').then(({ data }) => setShop(data.settings)).catch(() => {});
  }, []);
  return (
    <>
      <section className="hero wrap">
        <div className="hero-content">
          <span className="hero-kicker"><span className="kicker-line" /> A better kind of mobile store</span>
          <h1>Find your next<br /><em>favorite thing.</em></h1>
          <p>From the latest smartphones to the little things that make them yours — discover tech picked with you in mind.</p>
          <div className="hero-actions"><Link className="button button-dark" to="/products">Shop all products <ArrowRight size={17} /></Link><Link className="button button-quiet" to="/about">Get to know us</Link></div>
          <div className="hero-proof"><span><BadgeCheck size={17} /> Trusted local service</span><span><ShieldCheck size={17} /> Genuine products</span></div>
        </div>
        <div className="hero-art">
          <div className="hero-sun" />
          <div className="hero-photo">
            <img src="https://images.unsplash.com/photo-1592750475338-74b7b21085ab?auto=format&fit=crop&w=1100&q=88" alt="A new generation smartphone" />
            <div className="hero-photo-overlay" />
          </div>
          <div className="hero-note"><span className="note-icon"><Sparkles size={17} /></span><span><b>Tech that fits you</b><small>Advice, never pressure.</small></span></div>
          <div className="hero-index">01 <span>/</span> 03</div>
        </div>
      </section>

      <div className="promise-strip"><div className="wrap promise-inner"><span><Truck size={19} /><b>Local pickup</b><small>Convenient & simple</small></span><i /><span><ShieldCheck size={19} /><b>Genuine products</b><small>Quality you can trust</small></span><i /><span><Headphones size={19} /><b>Here to help</b><small>Real people, real advice</small></span><i /><span><Clock3 size={19} /><b>Easy order tracking</b><small>Always know what's next</small></span></div></div>

      <section className="section wrap categories-section">
        <SectionHeading eyebrow="Find your fit" title="Shop by category" copy="The essentials, all in one place." link="/products" />
        {categories.length ? <div className="category-grid">{categories.slice(0, 5).map((category, index) => <Link className={`category-tile category-tone-${index % 5}`} to={`/categories/${category.slug}`} key={category._id}>
          <div className="category-image">{category.image ? <img src={category.image} alt="" loading="lazy" /> : <Smartphone size={index === 0 ? 32 : 27} />}</div><span>{category.name}</span><ArrowRight size={16} />
        </Link>)}</div> : <div className="category-empty"><span>Smartphones</span><span>Accessories</span><span>Audio</span><span>Smart watches</span><Link to="/products">Explore products <ArrowRight size={15} /></Link></div>}
      </section>

      <ProductSection title="Picked for you" eyebrow="The good stuff" featured link="/products?featured=true" copy="A few favourites, chosen with care." />
      <ProductSection title="Customer favourites" eyebrow="The best sellers" sort="best_selling" link="/products?sort=best_selling" copy="Loved by the people who shop with us." />
      <ProductSection title="A little something extra" eyebrow="Special offers" onSale link="/products?onSale=true" copy="A good find at an even better price." />
      <section className="editorial-banner wrap">
        <div className="editorial-copy"><span className="eyebrow">Good tech, good people</span><h2>A little more than<br />just a phone shop.</h2><p>We believe finding your next device should feel simple. Come in for honest advice and leave with exactly what you need.</p><Link className="button button-light" to="/about">More about us <ArrowRight size={16} /></Link></div>
        <div className="editorial-image"><img src="https://images.unsplash.com/photo-1512499617640-c74ae3a79d37?auto=format&fit=crop&w=900&q=85" alt="A considered selection of mobile accessories" loading="lazy" /></div>
      </section>
      <ProductSection title="Little things. Big difference." eyebrow="Everyday essentials" category="mobile-accessories" link="/products" copy="Useful add-ons that make your day a little better." />

      <section className="contact-banner wrap">
        <div><span className="eyebrow">We're just around the corner</span><h2>Need a hand finding<br />the right one?</h2><p>Come by, give us a call or send a quick message. We're happy to help.</p></div>
        <div className="contact-banner-actions">{shop?.phone && <a href={`tel:${shop.phone}`} className="contact-number">{shop.phone}</a>}<Link className="button button-dark" to="/contact">Visit or contact us <ArrowRight size={17} /></Link></div>
        <div className="contact-watermark">SM</div>
      </section>
    </>
  );
}

function ProductsPage() {
  const { slug } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [brands, setBrands] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const search = params.get('search') || '';
  const category = params.get('category') || '';
  const activeCategory = categories.find((item) => item.slug === slug)?._id || category;
  const sort = params.get('sort') || '';
  const brand = params.get('brand') || '';
  const featured = params.get('featured') || '';
  const onSale = params.get('onSale') || '';
  useEffect(() => { api.get('/categories').then(({ data }) => setCategories(data.categories || [])).catch(() => {}); }, []);
  useEffect(() => {
    let active = true;
    setLoading(true); setError('');
    api.get('/products', { params: { search: search || undefined, category: slug || category || undefined, brand: brand || undefined, sort: sort || undefined, featured: featured || undefined, onSale: onSale || undefined, limit: 48 } })
      .then(({ data }) => {
        if (!active) return;
        const found = data.products || [];
        setProducts(found); setBrands([...new Set(found.map((item) => item.brand).filter(Boolean))]); setLoading(false);
      }).catch((e) => { if (active) { setError(getError(e)); setLoading(false); } });
    return () => { active = false; };
  }, [slug, search, category, sort, brand, featured, onSale]);
  const title = slug ? (categories.find((item) => item.slug === slug)?.name || 'Category') : params.get('onSale') ? 'Special offers' : params.get('featured') ? 'Featured products' : 'Shop all products';
  return (
    <div className="wrap listing-page">
      <div className="breadcrumbs"><Link to="/">Home</Link><ChevronRight size={14} />{title}</div>
      <div className="listing-title"><div><span className="eyebrow">The Santhan edit</span><h1>{title}</h1><p>Find something that feels just right.</p></div><span className="result-count">{products.length} {products.length === 1 ? 'item' : 'items'}</span></div>
      <div className="listing-controls">
        <label className="search-field"><Search size={18} /><input value={search} onChange={(e) => setParams((previous) => { const next = new URLSearchParams(previous); e.target.value ? next.set('search', e.target.value) : next.delete('search'); return next; }, { replace: true })} placeholder="Search products..." /></label>
        <select aria-label="Filter by category" value={activeCategory} onChange={(e) => {
          if (slug) {
            const selected = categories.find((item) => item._id === e.target.value);
            navigate(selected ? `/categories/${selected.slug}` : '/products');
          } else {
            setParams((previous) => { const next = new URLSearchParams(previous); e.target.value ? next.set('category', e.target.value) : next.delete('category'); return next; });
          }
        }}><option value="">All categories</option>{categories.map((item) => <option key={item._id} value={item._id}>{item.name}</option>)}</select>
        {brands.length > 0 && <select aria-label="Filter by brand" value={params.get('brand') || ''} onChange={(e) => setParams((previous) => { const next = new URLSearchParams(previous); e.target.value ? next.set('brand', e.target.value) : next.delete('brand'); return next; })}><option value="">All brands</option>{brands.map((brand) => <option key={brand}>{brand}</option>)}</select>}
        <select aria-label="Sort products" value={sort} onChange={(e) => setParams((previous) => { const next = new URLSearchParams(previous); e.target.value ? next.set('sort', e.target.value) : next.delete('sort'); return next; })}><option value="">Recommended</option><option value="best_selling">Best selling</option><option value="price_asc">Price: low to high</option><option value="price_desc">Price: high to low</option><option value="newest">Newest</option></select>
      </div>
      {error && <p className="inline-error">{error}</p>}
      {loading ? <div className="product-grid">{[1, 2, 3, 4].map((n) => <div className="skeleton-card" key={n} />)}</div>
        : products.length ? <div className="product-grid listing-grid">{products.map((product) => <ProductCard product={product} key={product._id} />)}</div>
          : <EmptyProducts />}
    </div>
  );
}

function ProductPage() {
  const { id } = useParams();
  const location = useLocation();
  const productBase = location.pathname.startsWith('/customer/') ? '/customer/products' : '/products';
  const [product, setProduct] = useState(null);
  const [related, setRelated] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [image, setImage] = useState(0);
  const { add } = useCart();
  const notify = useNotice();
  const [adding, setAdding] = useState(false);
  useEffect(() => {
    let active = true; setLoading(true); setError('');
    api.get(`/products/${id}`).then(({ data }) => {
      if (!active) return;
      setProduct(data.product);
      api.get('/products', { params: { category: data.product.category?._id, limit: 4 } }).then(({ data: result }) => {
        if (active) setRelated((result.products || []).filter((item) => item._id !== id).slice(0, 4));
      }).catch(() => {});
      setLoading(false);
    }).catch((e) => { if (active) { setError(getError(e)); setLoading(false); } });
    return () => { active = false; };
  }, [id]);
  if (loading) return <div className="wrap page-loading"><span className="spinner" /> Loading product...</div>;
  if (error) return <div className="wrap not-found"><div className="inline-error">{error}</div><Link className="button button-dark" to="/products">Browse products</Link></div>;
  if (!product) return <div className="wrap not-found"><h1>We couldn't find that product.</h1><Link className="button button-dark" to="/products">Browse products</Link></div>;
  const images = product.images?.length ? product.images : [];
  return (
    <>
      <div className="wrap product-detail-page">
        <div className="breadcrumbs"><Link to={location.pathname.startsWith('/customer/') ? '/customer/dashboard' : '/'}>Home</Link><ChevronRight size={14} /><Link to={productBase}>Shop</Link><ChevronRight size={14} />{product.name}</div>
        <div className="product-detail">
          <div className="detail-gallery"><div className="detail-main-image">{images[image] ? <img src={images[image]} alt={product.name} /> : <div className="image-placeholder"><Smartphone size={70} /></div>}</div>
            {images.length > 1 && <div className="thumbnail-row">{images.map((src, index) => <button className={index === image ? 'selected' : ''} key={src} onClick={() => setImage(index)}><img src={src} alt={`${product.name} view ${index + 1}`} /></button>)}</div>}
          </div>
          <div className="detail-copy"><span className="eyebrow">{product.brand || product.category?.name || 'Santhan Mobiles'}</span><h1>{product.name}</h1>
            <div className="detail-price"><b>{money(productPrice(product))}</b>{product.discountPrice != null && product.discountPrice < product.price && <del>{money(product.price)}</del>}</div>
            <p className="detail-description">{product.description}</p>
            <div className={`stock-status ${product.stock > 0 ? 'in-stock' : 'out-stock'}`}><span />{product.stock > 0 ? `${product.stock} in stock` : 'Currently unavailable'}</div>
            {product.stock > 0 && <div className="purchase-row"><div className="quantity-picker"><button onClick={() => setQuantity(Math.max(1, quantity - 1))} aria-label="Decrease quantity"><Minus size={15} /></button><span>{quantity}</span><button onClick={() => setQuantity(Math.min(product.stock, quantity + 1))} aria-label="Increase quantity"><Plus size={15} /></button></div><button className="button button-dark add-cart" disabled={adding} onClick={async () => { setAdding(true); try { await add(product, quantity); notify('Added to your cart'); } catch (error) { notify(getError(error)); } finally { setAdding(false); } }}>Add to cart <ShoppingBag size={17} /></button></div>}
            <div className="detail-points"><span><Check size={16} /> Genuine product</span><span><Check size={16} /> Local pickup available</span><span><Check size={16} /> Friendly after-sales care</span></div>
            {product.specifications && Object.keys(product.specifications).length > 0 && <div className="specs"><h3>Specifications</h3>{Object.entries(product.specifications).map(([key, value]) => <div key={key}><span>{key}</span><b>{value}</b></div>)}</div>}
          </div>
        </div>
      </div>
      {related.length > 0 && <section className="section wrap"><SectionHeading eyebrow="More to love" title="You might also like" link={productBase} /><div className="product-grid">{related.map((item) => <ProductCard key={item._id} product={item} />)}</div></section>}
    </>
  );
}

function CustomerGuard({ children }) {
  const { customer, authLoading } = useCustomer();
  const location = useLocation();
  if (authLoading) return <div className="wrap page-loading"><span className="spinner" /> Checking your account…</div>;
  return customer ? children : <Navigate to="/login" replace state={{ from: location.pathname }} />;
}

function CustomerAuthPage({ signup = false }) {
  const { setCustomer } = useCustomer();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ name: '', email: '', mobile: '', password: '', confirmPassword: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  async function submit(event) {
    event.preventDefault(); setLoading(true); setError('');
    if (signup && form.password !== form.confirmPassword) {
      setError('Passwords do not match.');
      setLoading(false);
      return;
    }
    try {
      await api.post(signup ? '/auth/signup' : '/auth/customer/login',
        signup
          ? { name: form.name, email: form.email, mobile: form.mobile, password: form.password }
          : { email: form.email, password: form.password });
      const { data } = await api.get('/auth/customer/me');
      setCustomer(data.customer || data.user || null);
      navigate(location.state?.from || '/customer/dashboard', { replace: true });
    } catch (requestError) { setError(getError(requestError)); }
    finally { setLoading(false); }
  }
  return <div className="wrap customer-auth content-page">
    <div className="customer-auth-card"><span className="eyebrow">{signup ? 'Join the Santhan community' : 'Welcome back'}</span>
      <h1>{signup ? 'Create your account.' : 'Sign in to your account.'}</h1>
      <p>{signup ? 'Track orders and keep your cart in sync.' : 'Your orders and saved cart are waiting.'}</p>
      {error && <div className="form-error" role="alert">{error}</div>}
      <form className="customer-form" onSubmit={submit}>
        {signup && <label>Full name<input required minLength="2" maxLength="100" autoComplete="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>}
        <label>Email address<input required type="email" autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
        {signup && <label>Mobile number<input required type="tel" inputMode="numeric" pattern="[0-9]{8,15}" maxLength="15" autoComplete="tel" value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} /></label>}
        <label>Password<input required type="password" minLength={signup ? 8 : undefined} autoComplete={signup ? 'new-password' : 'current-password'} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></label>
        {signup && <label>Confirm password<input required type="password" minLength="8" autoComplete="new-password" value={form.confirmPassword} onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })} /></label>}
        <button className="button button-dark button-full" disabled={loading}>{loading ? 'Please wait…' : signup ? 'Create account' : 'Sign in'} <ArrowRight size={16} /></button>
      </form>
      <p className="customer-auth-switch">{signup ? 'Already have an account?' : 'New to Santhan Mobiles?'} <Link to={signup ? '/login' : '/signup'}>{signup ? 'Sign in' : 'Create an account'}</Link></p>
    </div>
  </div>;
}
function SignupPage() { return <CustomerAuthPage signup />; }
function CustomerLoginPage() { return <CustomerAuthPage />; }

function CustomerDashboard() {
  const { customer } = useCustomer();
  const { cart } = useCart();
  const navigate = useNavigate();
  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState('');
  useEffect(() => { api.get('/categories').then(({ data }) => setCategories(data.categories || [])).catch(() => setCategories([])); }, []);
  const phoneCategory = categories.find((item) => /smart.?phones?|mobile phones?/i.test(`${item.name} ${item.slug}`));
  const cartCount = cart.reduce((total, item) => total + item.quantity, 0);
  return <>
    <div className="wrap customer-page content-page">
      <div className="listing-title"><div><span className="eyebrow">Your Santhan account</span><h1>Hello{customer?.name ? `, ${customer.name.split(' ')[0]}` : ''}.</h1><p>Find your next device, review your orders or update your profile.</p></div></div>
      <div className="customer-dashboard-tools">
        <form className="search-field customer-dashboard-search" onSubmit={(event) => { event.preventDefault(); navigate(`/customer/products?search=${encodeURIComponent(search.trim())}`); }}>
          <Search size={18} /><input aria-label="Search products" placeholder="Search phones and accessories..." value={search} onChange={(event) => setSearch(event.target.value)} />
          <button className="button button-dark" type="submit">Search</button>
        </form>
        <Link className="customer-cart-summary" to="/customer/cart"><ShoppingBag size={18} /><span>Cart</span><b>{cartCount}</b></Link>
      </div>
      <div className="customer-link-grid">
        <Link to="/customer/products"><ShoppingBag /><b>Browse products</b><span>Find your next favourite.</span></Link>
        <Link to="/customer/orders"><PackageCheck /><b>Your orders</b><span>View status and order details.</span></Link>
        <Link to="/customer/profile"><Smartphone /><b>Your profile</b><span>Keep your contact details current.</span></Link>
      </div>
      <section className="customer-category-section">
        <SectionHeading eyebrow="Find your fit" title="Shop by category" link="/customer/products" />
        {categories.length
          ? <div className="category-grid customer-category-grid">{categories.slice(0, 6).map((category, index) => <Link className={`category-tile category-tone-${index % 5}`} to={`/customer/products?category=${encodeURIComponent(category._id)}`} key={category._id}>
            <div className="category-image">{category.image ? <img src={category.image} alt="" loading="lazy" /> : <Smartphone size={26} />}</div><span>{category.name}</span><ArrowRight size={16} />
          </Link>)}</div>
          : <p className="admin-empty">Categories are temporarily unavailable.</p>}
      </section>
    </div>
    <ProductSection title="Picked for you" eyebrow="Featured products" featured link="/customer/products?featured=true" copy="A few favourites, selected by our store." />
    <ProductSection title="Latest mobile phones" eyebrow="New arrivals" category={phoneCategory?.slug || 'smartphones'} sort="newest" link="/customer/products?sort=newest" copy="Explore the newest phones available at Santhan Mobiles." />
  </>;
}

function CartPage({ customerRoute = false }) {
  const { cart, setQuantity, remove, loading: cartLoading, error: cartError, refresh } = useCart();
  const [actionError, setActionError] = useState('');
  const subtotal = cart.reduce((total, item) => total + productPrice(item.product) * item.quantity, 0);
  async function changeQuantity(id, quantity) {
    setActionError('');
    try { await setQuantity(id, quantity); } catch (requestError) { setActionError(getError(requestError)); }
  }
  async function removeItem(id) {
    setActionError('');
    try { await remove(id); } catch (requestError) { setActionError(getError(requestError)); }
  }
  return (
    <div className="wrap content-page">
      <div className="breadcrumbs"><Link to={customerRoute ? '/customer/dashboard' : '/'}>Home</Link><ChevronRight size={14} />Your cart</div>
      <div className="listing-title"><div><span className="eyebrow">Almost yours</span><h1>Your cart</h1></div><span className="result-count">{cart.length} {cart.length === 1 ? 'item' : 'items'}</span></div>
      {(actionError || cartError) && <div className="form-error" role="alert">{actionError || cartError}</div>}
      {cartLoading ? <div className="page-loading"><span className="spinner" /> Loading your cart…</div> : cartError && !cart.length ? <div className="empty-cart"><h2>We couldn’t load your cart.</h2><button className="button button-outline" onClick={refresh}>Try again</button></div> : !cart.length ? <div className="empty-cart"><span className="empty-icon"><ShoppingBag /></span><h2>Your cart is taking a little break.</h2><p>Let's find something you'll love.</p><Link className="button button-dark" to={customerRoute ? '/customer/products' : '/products'}>Browse the collection <ArrowRight size={17} /></Link></div> :
        <div className="cart-layout"><div className="cart-items">{cart.map(({ product, quantity, _id: cartItemId }) => <article className="cart-item" key={cartItemId || product._id}>
          <Link to={`${customerRoute ? '/customer/products' : '/products'}/${product._id}`} className="cart-item-image">{product.images?.[0] ? <img src={product.images[0]} alt={product.name} /> : <Smartphone />}</Link>
          <div className="cart-item-info"><span className="product-brand">{product.brand}</span><Link className="product-title" to={`${customerRoute ? '/customer/products' : '/products'}/${product._id}`}>{product.name}</Link><span className="cart-item-price">{money(productPrice(product))}</span>
            <div className="cart-item-actions"><div className="quantity-picker"><button onClick={() => changeQuantity(cartItemId || product._id, quantity - 1)} aria-label="Decrease quantity"><Minus size={14} /></button><span>{quantity}</span><button disabled={quantity >= product.stock} onClick={() => changeQuantity(cartItemId || product._id, quantity + 1)} aria-label="Increase quantity"><Plus size={14} /></button></div><button className="remove-link" onClick={() => removeItem(cartItemId || product._id)}>Remove</button></div>
          </div><b className="cart-line-total">{money(productPrice(product) * quantity)}</b>
        </article>)}</div>
        <aside className="order-summary"><h2>Order summary</h2><div><span>Subtotal</span><b>{money(subtotal)}</b></div><div><span>Delivery</span><span>Arrange with store</span></div><p>We’ll confirm pickup or delivery details when we get in touch.</p><div className="summary-total"><span>Total</span><b>{money(subtotal)}</b></div><Link className="button button-dark button-full" to={customerRoute ? '/customer/checkout' : '/checkout'}>Continue to checkout <ArrowRight size={17} /></Link><Link className="continue-link" to={customerRoute ? '/customer/products' : '/products'}><ArrowLeft size={15} /> Continue shopping</Link></aside>
        </div>}
    </div>
  );
}

function CheckoutPage() {
  const { customer, authLoading } = useCustomer();
  if (authLoading) return <div className="wrap page-loading"><span className="spinner" /> Checking your account…</div>;
  if (customer) return <Navigate to="/customer/checkout" replace />;
  return <div className="wrap customer-auth content-page"><div className="customer-auth-card"><span className="eyebrow">Secure checkout</span><h1>Sign in to place your order.</h1><p>Checkout uses your account and saved server cart. Your guest cart will remain on this device.</p><Link className="button button-dark button-full" to="/login" state={{ from: '/customer/checkout' }}>Sign in to continue <ArrowRight size={16} /></Link><p className="customer-auth-switch">New customer? <Link to="/signup" state={{ from: '/customer/checkout' }}>Create an account</Link></p></div></div>;
}

function CustomerCheckoutPage() {
  const { cart, clear, loading: cartLoading, error: cartError, refresh } = useCart();
  const { customer } = useCustomer();
  const navigate = useNavigate();
  const keyRef = useRef('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ address: customer?.address || '', city: '', state: '', pincode: '', notes: '' });
  const total = cart.reduce((sum, item) => sum + productPrice(item.product) * item.quantity, 0);
  const update = (event) => setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  async function submit(event) {
    event.preventDefault();
    if (!cart.length || submitting) return;
    setSubmitting(true); setError('');
    if (!keyRef.current) keyRef.current = globalThis.crypto?.randomUUID?.() || `order-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    try {
      const { data } = await api.post('/orders/checkout',
        { address: form.address, city: form.city, state: form.state, pincode: form.pincode, notes: form.notes },
        { headers: { 'Idempotency-Key': keyRef.current } });
      await clear();
      navigate('/order-success', { state: { order: data.order, customerOrder: true } });
    } catch (requestError) { setError(getError(requestError)); }
    finally { setSubmitting(false); }
  }
  if (cartLoading) return <div className="wrap page-loading"><span className="spinner" /> Loading your saved cart…</div>;
  if (cartError) return <div className="wrap empty-cart"><h2>We couldn’t load your saved cart.</h2><p>{cartError}</p><button className="button button-outline" onClick={refresh}>Try again</button></div>;
  if (!cart.length) return <div className="wrap empty-cart"><h2>Your cart is empty.</h2><p>Add products to your saved cart before checkout.</p><Link className="button button-dark" to="/customer/products">Shop products</Link></div>;
  return <div className="wrap content-page customer-page">
    <div className="breadcrumbs"><Link to="/customer/dashboard">Account</Link><ChevronRight size={14} /><Link to="/customer/cart">Cart</Link><ChevronRight size={14} />Checkout</div>
    <div className="listing-title"><div><span className="eyebrow">Cash on delivery</span><h1>Checkout</h1><p>Order as {customer?.email || customer?.name || 'signed-in customer'}.</p></div></div>
    {error && <div className="form-error" role="alert">{error}</div>}
    <form className="checkout-layout customer-checkout" onSubmit={submit}>
      <div className="checkout-form">
        <section className="form-section"><h2>Delivery address</h2>
          <label>Address<input required maxLength="500" name="address" value={form.address} onChange={update} autoComplete="street-address" /></label>
          <div className="customer-form-row"><label>City<input required maxLength="100" name="city" value={form.city} onChange={update} autoComplete="address-level2" /></label><label>State<input required maxLength="100" name="state" value={form.state} onChange={update} autoComplete="address-level1" /></label></div>
          <label>PIN code<input required inputMode="numeric" pattern="[0-9]{6}" maxLength="6" name="pincode" value={form.pincode} onChange={update} autoComplete="postal-code" /></label>
          <label>Order notes <span className="optional">Optional</span><textarea name="notes" value={form.notes} onChange={update} maxLength="500" rows="3" /></label>
        </section>
        <section className="form-section"><h2>Payment method</h2><div className="choice-card customer-cod"><span><b>Cash on delivery</b><small>Pay when your order is delivered.</small></span><b>COD</b></div></section>
      </div>
      <aside className="order-summary"><h2>Your saved cart</h2>{cart.map(({ product, quantity, _id }) => <div className="checkout-line customer-order-item" key={_id || product._id}><img src={product.images?.[0] || imageFallback} alt="" loading="lazy" /><span>{product.name} × {quantity}</span><b>{money(productPrice(product) * quantity)}</b></div>)}<div className="summary-total"><span>Total</span><b>{money(total)}</b></div><button className="button button-dark button-full" type="submit" disabled={submitting}>{submitting ? 'Placing order…' : 'Place order'} <ArrowRight size={17} /></button><small className="secure-note"><ShieldCheck size={15} /> No online payment is taken. Your order is only confirmed after the server accepts it.</small></aside>
    </form>
  </div>;
}

function CustomerOrders() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    api.get('/orders/my-orders').then(({ data }) => setOrders(data.orders || []))
      .catch((requestError) => setError(getError(requestError))).finally(() => setLoading(false));
  }, []);
  return <div className="wrap customer-page content-page">
    <div className="listing-title"><div><span className="eyebrow">Your purchases</span><h1>Your orders</h1><p>Order updates and details in one place.</p></div></div>
    {loading ? <div className="page-loading"><span className="spinner" /> Loading your orders…</div>
      : error ? <div className="form-error" role="alert">{error}</div>
        : !orders.length ? <div className="empty-cart"><PackageCheck /><h2>No orders yet.</h2><p>Your placed orders will appear here.</p><Link className="button button-dark" to="/customer/products">Browse products</Link></div>
          : <div className="customer-order-list">{orders.map((order) => <Link className="customer-order-card" key={order._id} to={`/customer/orders/${order._id}`}>
            <span><b>Order {order.orderId || order._id}</b><small>{order.createdAt ? new Date(order.createdAt).toLocaleDateString('en-IN', { dateStyle: 'medium' }) : 'Date unavailable'}</small></span>
            <span className={`status-pill status-${(order.status || 'pending').toLowerCase().replaceAll(' ', '-')}`}>{order.status || 'Pending'}</span>
            <b>{money(order.totalAmount ?? order.total ?? 0)}</b><ChevronRight size={18} />
          </Link>)}</div>}
  </div>;
}

function CustomerOrderDetails() {
  const { id } = useParams();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cancelling, setCancelling] = useState(false);
  useEffect(() => {
    let active = true;
    api.get(`/orders/my-orders/${id}`).then(({ data }) => { if (active) setOrder(data.order || data); })
      .catch((requestError) => { if (active) setError(getError(requestError)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id]);
  async function cancelOrder() {
    setCancelling(true); setError('');
    try { const { data } = await api.post(`/orders/my-orders/${id}/cancel`); setOrder(data.order || data); }
    catch (requestError) { setError(getError(requestError)); }
    finally { setCancelling(false); }
  }
  if (loading) return <div className="wrap page-loading"><span className="spinner" /> Loading order…</div>;
  if (error && !order) return <div className="wrap customer-page content-page"><div className="form-error" role="alert">{error}</div><Link to="/customer/orders">Back to orders</Link></div>;
  const items = order?.items || [];
  const canCancel = (order?.status || '').toLowerCase() === 'pending';
  return <div className="wrap customer-page content-page">
    <div className="breadcrumbs"><Link to="/customer/orders">Your orders</Link><ChevronRight size={14} />Order details</div>
    <div className="listing-title"><div><span className="eyebrow">Order details</span><h1>{order?.orderId || order?._id}</h1><p>{order?.createdAt ? new Date(order.createdAt).toLocaleString('en-IN') : ''}</p></div><span className={`status-pill status-${(order?.status || 'pending').toLowerCase().replaceAll(' ', '-')}`}>{order?.status || 'Pending'}</span></div>
    {error && <div className="form-error" role="alert">{error}</div>}
    <section className="customer-order-detail">
      <h2>Items</h2>{items.map((item, index) => {
        const product = item.product && typeof item.product === 'object' ? item.product : item;
        const name = product.name || item.name || 'Product';
        const price = item.unitPrice ?? item.price ?? productPrice(product);
        return <div className="checkout-line customer-order-item" key={item._id || `${name}-${index}`}>{item.image && <img src={item.image} alt="" loading="lazy" />}<span>{name} × {item.quantity}</span><b>{money(price * item.quantity)}</b></div>;
      })}
      <div className="summary-total"><span>Total</span><b>{money(order?.totalAmount ?? order?.total ?? 0)}</b></div>
      {(order?.address || order?.city) && <div className="customer-order-address"><b>Delivery address</b><span>{[order.address, order.city, order.state, order.pincode].filter(Boolean).join(', ')}</span></div>}
      <div className="customer-order-address"><b>Payment method</b><span>{order?.paymentMethod === 'cash_on_delivery' ? 'Cash on delivery' : order?.paymentMethod || 'Not specified'}</span></div>
      {canCancel && <button className="button button-outline" disabled={cancelling} onClick={cancelOrder}>{cancelling ? 'Cancelling…' : 'Cancel order'}</button>}
    </section>
  </div>;
}

function CustomerProfile() {
  const { customer, setCustomer } = useCustomer();
  const [form, setForm] = useState({ name: '', email: '', mobile: '', address: '' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  useEffect(() => {
    api.get('/customers/me').then(({ data }) => {
      const profile = data.customer || data;
      setForm({ name: profile.name || '', email: profile.email || '', mobile: profile.mobile || '', address: profile.address || '' });
    }).catch((requestError) => setError(getError(requestError))).finally(() => setLoading(false));
  }, []);
  async function submit(event) {
    event.preventDefault(); setSaving(true); setError(''); setSuccess('');
    try {
      const { data } = await api.put('/customers/me', form);
      const profile = data.customer || data;
      setForm({ name: profile.name || form.name, email: profile.email || form.email, mobile: profile.mobile || form.mobile, address: profile.address || form.address });
      setCustomer((current) => ({ ...current, ...profile }));
      setSuccess('Your profile has been updated.');
    } catch (requestError) { setError(getError(requestError)); }
    finally { setSaving(false); }
  }
  return <div className="wrap customer-page content-page">
    <div className="listing-title"><div><span className="eyebrow">Account settings</span><h1>Your profile</h1><p>Update your contact details.</p></div></div>
    {loading ? <div className="page-loading"><span className="spinner" /> Loading your profile…</div> : <section className="customer-profile-card">
      {error && <div className="form-error" role="alert">{error}</div>}{success && <div className="customer-success" role="status">{success}</div>}
      <form className="customer-form" onSubmit={submit}>
        <label>Full name<input required minLength="2" maxLength="100" autoComplete="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
        <label>Email address<input required type="email" autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
        <label>Mobile number<input required type="tel" inputMode="numeric" pattern="[0-9]{8,15}" maxLength="15" autoComplete="tel" value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} /></label>
        <label>Address<input maxLength="500" autoComplete="street-address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></label>
        <button className="button button-dark" disabled={saving}>{saving ? 'Saving…' : 'Save changes'} <Check size={16} /></button>
      </form>
    </section>}
  </div>;
}

function OrderSuccessPage() {
  const { state } = useLocation();
  const order = state?.order;
  return <div className="wrap success-page"><span className="success-check"><Check size={32} /></span><span className="eyebrow">Order received</span><h1>Thanks for choosing<br />Santhan Mobiles.</h1><p>Your order was accepted. Our team will be in touch to confirm the next steps.</p>
    {order && <div className="order-id-card"><span>Your order number</span><b>{order.orderId}</b><small>Keep this number to track your order.</small></div>}
    <div className="success-actions">{state?.customerOrder ? <Link className="button button-dark" to="/customer/orders">View my orders <ArrowRight size={16} /></Link> : <Link className="button button-dark" to={order ? `/track-order?orderId=${encodeURIComponent(order.orderId)}` : '/track-order'}>Track your order <ArrowRight size={16} /></Link>}<Link className="button button-outline" to={state?.customerOrder ? '/customer/products' : '/products'}>Keep browsing</Link></div>
  </div>;
}

function TrackOrderPage() {
  const [params] = useSearchParams();
  const notify = useNotice();
  const [form, setForm] = useState({ orderId: params.get('orderId') || '', mobile: '' });
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(false);
  async function track(event) {
    event.preventDefault(); setLoading(true); setOrder(null);
    try { const { data } = await api.get('/orders/track', { params: form }); setOrder(data.order); }
    catch (error) { notify(getError(error)); }
    finally { setLoading(false); }
  }
  return <div className="wrap track-page"><div className="breadcrumbs"><Link to="/">Home</Link><ChevronRight size={14} />Track an order</div>
    <div className="track-card"><span className="eyebrow">A little peace of mind</span><h1>Where’s my order?</h1><p>Enter your order number and the mobile number used at checkout.</p>
      <form onSubmit={track}><label>Order number<input required value={form.orderId} onChange={(e) => setForm({ ...form, orderId: e.target.value })} placeholder="e.g. SM-12345678" /></label><label>Mobile number<input required value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} placeholder="Number used when ordering" /></label><button className="button button-dark button-full" disabled={loading}>{loading ? 'Looking it up…' : 'Find my order'} <ArrowRight size={16} /></button></form>
      {order && <div className="tracking-result"><div className="tracking-result-head"><span>Order {order.orderId}</span><b className={`status-pill status-${order.status.toLowerCase().replaceAll(' ', '-')}`}>{order.status}</b></div><p>Placed on {new Date(order.createdAt).toLocaleDateString('en-IN', { dateStyle: 'long' })}</p><div className="tracking-items">{order.items.map((item) => <span key={item._id || item.name}>{item.name} × {item.quantity}</span>)}</div><small>Need help? Contact our team and mention your order number.</small></div>}
    </div>
  </div>;
}

function InfoPage({ page }) {
  const [settings, setSettings] = useState(null);
  useEffect(() => { api.get('/shop/settings').then(({ data }) => setSettings(data.settings)).catch(() => {}); }, []);
  const about = page === 'about';
  return <div className="wrap info-page"><div className="breadcrumbs"><Link to="/">Home</Link><ChevronRight size={14} />{about ? 'About us' : 'Contact'}</div>
    <div className="info-hero"><span className="eyebrow">{about ? 'A local store, with a personal touch' : 'We’re here when you need us'}</span><h1>{about ? <>Good tech is great.<br /><em>Good people make it better.</em></> : <>Let’s get you<br /><em>connected.</em></>}</h1><p>{about ? 'Santhan Mobiles is your neighbourhood place for phones, accessories and honest advice. We help you find what fits — without the fuss.' : 'Questions about a product, an order, or just need a recommendation? Drop in or get in touch.'}</p></div>
    <div className="info-grid"><section className="info-card"><span className="info-icon"><Smartphone /></span><h2>{settings?.name || 'Santhan Mobiles'}</h2><p>{settings?.address || 'Your local destination for phones and accessories.'}</p>{settings?.hours && <p><b>Opening hours</b><br />{settings.hours}</p>}</section>
      <section className="info-card"><span className="info-icon"><Headphones /></span><h2>Talk to a real person</h2>{settings?.phone && <p><a href={`tel:${settings.phone}`}>{settings.phone}</a></p>}{settings?.email && <p><a href={`mailto:${settings.email}`}>{settings.email}</a></p>}{settings?.whatsapp && <p><a href={`https://wa.me/${settings.whatsapp.replace(/\D/g, '')}`} target="_blank" rel="noreferrer">Message us on WhatsApp ↗</a></p>}<Link className="text-link" to="/track-order">Need to track an order? <ArrowRight size={15} /></Link></section>
      {settings?.mapUrl && <section className="info-map"><iframe title="Store location" src={settings.mapUrl} loading="lazy" referrerPolicy="no-referrer-when-downgrade" /></section>}
    </div>
  </div>;
}

function NotFound() { return <div className="wrap not-found"><span className="eyebrow">Page not found</span><h1>Looks like this page wandered off.</h1><Link className="button button-dark" to="/">Back to the home page</Link></div>; }

function AdminGuard() {
  const [status, setStatus] = useState('checking');
  useEffect(() => { api.get('/auth/me').then(() => setStatus('ready')).catch(() => setStatus('guest')); }, []);
  if (status === 'checking') return <div className="admin-loading"><span className="spinner" /> Securing your workspace…</div>;
  return status === 'ready' ? <Outlet /> : <Navigate to="/admin/login" replace />;
}

function AdminLoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  async function submit(event) {
    event.preventDefault(); setLoading(true); setError('');
    try { await api.post('/auth/login', { email, password }); navigate('/admin/dashboard', { replace: true }); }
    catch (e) { setError(getError(e)); }
    finally { setLoading(false); }
  }
  return <div className="admin-login"><Link className="brand" to="/"><span className="brand-mark"><Smartphone size={22} /></span><span className="brand-copy"><b>Santhan Mobiles</b><small>ADMIN WORKSPACE</small></span></Link>
    <div className="login-card"><span className="eyebrow">Welcome back</span><h1>Sign in to your store.</h1><p>Manage your products, orders and more.</p>{error && <div className="form-error">{error}</div>}
      <form onSubmit={submit}><label>Email address<input required type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} /></label><label>Password<input required type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></label><button className="button button-dark button-full" disabled={loading}>{loading ? 'Signing in…' : 'Sign in'} <ArrowRight size={16} /></button></form>
    </div><Link className="back-store" to="/">← Back to storefront</Link>
  </div>;
}

const adminLinks = [
  { path: '/admin/dashboard', label: 'Overview', icon: '◫' },
  { path: '/admin/products', label: 'Products', icon: '▦' },
  { path: '/admin/categories', label: 'Categories', icon: '◇' },
  { path: '/admin/orders', label: 'Orders', icon: '▤' },
  { path: '/admin/customers', label: 'Customers', icon: '◎' },
  { path: '/admin/settings', label: 'Shop settings', icon: '⚙' },
];

function AdminLayout() {
  const navigate = useNavigate();
  const notify = useNotice();
  const [admin, setAdmin] = useState(null);
  useEffect(() => { api.get('/auth/me').then(({ data }) => setAdmin(data.admin)).catch(() => {}); }, []);
  async function logout() {
    try { await api.post('/auth/logout'); navigate('/admin/login', { replace: true }); }
    catch (error) { notify(getError(error)); }
  }
  return <div className="admin-shell"><aside className="admin-sidebar">
    <Link className="brand admin-brand" to="/admin/dashboard"><span className="brand-mark"><Smartphone size={22} /></span><span className="brand-copy"><b>Santhan Mobiles</b><small>STORE ADMIN</small></span></Link>
    <div className="sidebar-label">WORKSPACE</div><nav>{adminLinks.map((item) => <NavLink key={item.path} to={item.path} className={({ isActive }) => `admin-nav-link ${isActive ? 'active' : ''}`}><span className="admin-nav-icon">{item.icon}</span>{item.label}</NavLink>)}</nav>
    <div className="sidebar-bottom"><Link to="/" className="storefront-link">↗ View storefront</Link><button className="logout-button" onClick={logout}><span className="avatar">{(admin?.name || admin?.email || 'A').charAt(0).toUpperCase()}</span><span>{admin?.name || admin?.email || 'Administrator'}<small>Sign out</small></span><ArrowRight size={15} /></button></div>
  </aside><main className="admin-main"><Outlet /></main></div>;
}

function AdminPageHeader({ eyebrow, title, copy, action }) {
  return <div className="admin-page-header"><div><span className="eyebrow">{eyebrow}</span><h1>{title}</h1>{copy && <p>{copy}</p>}</div>{action}</div>;
}

function AdminDashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api.get('/admin/dashboard').then(({ data: result }) => setData(result.dashboard)).catch((e) => setError(getError(e))); }, []);
  if (error) return <div className="admin-content"><div className="form-error">{error}</div></div>;
  if (!data) return <div className="admin-content"><div className="page-loading"><span className="spinner" /> Loading overview…</div></div>;
  const cards = [
    ['Total products', data.totalProducts, 'Products in your catalogue', '▦'],
    ['Total categories', data.totalCategories, 'Ways to browse your store', '◇'],
    ['Total orders', data.totalOrders, 'All-time orders', '▤'],
    ['Pending orders', data.pendingOrders, 'Need your attention', '◷'],
    ['Completed orders', data.completedOrders, 'Successfully delivered', '✓'],
    ['Total sales', money(data.totalSales), 'Delivered orders', '₹'],
  ];
  return <div className="admin-content"><AdminPageHeader eyebrow="Your store at a glance" title="Good day." copy="Here’s what’s happening with your store today." />
    <div className="stats-grid">{cards.map(([title, value, note, icon]) => <div className="stat-card" key={title}><div className="stat-top"><span>{title}</span><i>{icon}</i></div><b>{value}</b><small>{note}</small></div>)}</div>
    <div className="dashboard-lower"><section className="admin-panel"><div className="panel-heading"><div><h2>Recent orders</h2><p>Your latest customer orders.</p></div><Link to="/admin/orders" className="text-link">All orders <ArrowRight size={15} /></Link></div>
      {data.recentOrders?.length ? <div className="admin-table-wrap"><table><thead><tr><th>Order</th><th>Customer</th><th>Date</th><th>Total</th><th>Status</th></tr></thead><tbody>{data.recentOrders.map((order) => <tr key={order._id}><td><b>{order.orderId}</b></td><td>{order.customer?.name || 'Customer'}</td><td>{new Date(order.createdAt).toLocaleDateString('en-IN')}</td><td>{money(order.total)}</td><td><StatusPill status={order.status} /></td></tr>)}</tbody></table></div> : <p className="admin-empty">No orders yet. They’ll show up here.</p>}
    </section><section className="admin-panel low-stock-panel"><div className="panel-heading"><div><h2>Low stock</h2><p>Products running low.</p></div><Link to="/admin/products" className="text-link">Manage <ArrowRight size={15} /></Link></div>
      {data.lowStockProducts?.length ? data.lowStockProducts.map((product) => <div className="low-stock-row" key={product._id}><span>{product.name}</span><b>{product.stock} left</b></div>) : <p className="admin-empty">Stock levels look good.</p>}
    </section></div>
  </div>;
}

function StatusPill({ status }) { return <span className={`status-pill status-${(status || '').toLowerCase().replaceAll(' ', '-')}`}>{status}</span>; }

function AdminProducts() {
  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const notify = useNotice();
  async function load() {
    try { const { data } = await api.get('/products/manage', { params: { search, limit: 100 } }); setProducts(data.products || []); setError(''); }
    catch (e) { setError(getError(e)); }
  }
  useEffect(() => { load(); }, [search]);
  async function remove(product) {
    if (!window.confirm(`Delete “${product.name}”? This cannot be undone.`)) return;
    try { await api.delete(`/products/${product._id}`); notify('Product deleted'); load(); } catch (e) { notify(getError(e)); }
  }
  return <div className="admin-content"><AdminPageHeader eyebrow="Your catalogue" title="Products" copy="Keep your store fresh and up to date." action={<Link className="button button-dark" to="/admin/products/add"><Plus size={17} /> Add product</Link>} />
    <div className="admin-toolbar"><label className="search-field"><Search size={17} /><input placeholder="Search products..." value={search} onChange={(e) => setSearch(e.target.value)} /></label></div>
    {error && <div className="form-error">{error}</div>}
    <section className="admin-panel"><div className="admin-table-wrap"><table><thead><tr><th>Product</th><th>Category</th><th>Price</th><th>Stock</th><th>Status</th><th /></tr></thead>
      <tbody>{products.map((product) => <tr key={product._id}><td><div className="table-product">{product.images?.[0] ? <img src={product.images[0]} alt="" /> : <span className="table-product-placeholder"><Smartphone size={18} /></span>}<span><b>{product.name}</b><small>{product.brand}</small></span></div></td><td>{product.category?.name || '—'}</td><td>{money(productPrice(product))}</td><td>{product.stock}</td><td><span className={`status-pill ${product.isActive ? 'status-delivered' : 'status-cancelled'}`}>{product.isActive ? 'Active' : 'Disabled'}</span></td><td><div className="table-actions"><Link to={`/admin/products/edit/${product._id}`}>Edit</Link><button onClick={() => remove(product)}>Delete</button></div></td></tr>)}</tbody></table>
      {!products.length && !error && <p className="admin-empty">No products match your search. Add your first product to get started.</p>}</div></section>
  </div>;
}

function AdminProductEditor() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const notify = useNotice();
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ name: '', brand: '', category: '', description: '', price: '', discountPrice: '', stock: '0', images: [], specificationsText: '{}', featured: false, isActive: true });
  useEffect(() => {
    api.get('/categories').then(({ data }) => setCategories(data.categories || [])).catch((e) => setError(getError(e)));
    if (isEdit) api.get(`/products/manage/${id}`).then(({ data }) => {
      const product = data.product;
      setForm({ name: product.name || '', brand: product.brand || '', category: product.category?._id || product.category || '', description: product.description || '', price: product.price ?? '', discountPrice: product.discountPrice ?? '', stock: product.stock ?? 0, images: product.images || [], specificationsText: JSON.stringify(product.specifications || {}, null, 2), featured: Boolean(product.featured), isActive: product.isActive !== false });
    }).catch((e) => setError(getError(e))).finally(() => setLoading(false));
    else setLoading(false);
  }, [id, isEdit]);
  const update = (event) => setForm((current) => ({ ...current, [event.target.name]: event.target.type === 'checkbox' ? event.target.checked : event.target.value }));
  async function upload(event) {
    const files = Array.from(event.target.files || []);
    if (!files.length) return;
    setUploading(true);
    try {
      const body = new FormData(); files.forEach((file) => body.append('images', file));
      const { data } = await api.post('/uploads/images', body, { headers: { 'Content-Type': 'multipart/form-data' } });
      setForm((current) => ({ ...current, images: [...current.images, ...data.urls] }));
      notify(`${data.urls.length} image${data.urls.length === 1 ? '' : 's'} uploaded`);
    } catch (e) { setError(getError(e)); }
    finally { setUploading(false); event.target.value = ''; }
  }
  async function submit(event) {
    event.preventDefault(); setSaving(true); setError('');
    let specifications;
    try { specifications = JSON.parse(form.specificationsText || '{}'); if (!specifications || Array.isArray(specifications) || typeof specifications !== 'object') throw new Error('Specifications must be a JSON object.'); }
    catch { setError('Specifications must be valid JSON, for example {"Storage":"128GB"}.'); setSaving(false); return; }
    const payload = { name: form.name, brand: form.brand, category: form.category, description: form.description, price: Number(form.price), discountPrice: form.discountPrice === '' ? null : Number(form.discountPrice), stock: Number(form.stock), images: form.images, specifications, featured: form.featured, isActive: form.isActive };
    try { if (isEdit) await api.put(`/products/${id}`, payload); else await api.post('/products', payload); notify(isEdit ? 'Product updated' : 'Product created'); navigate('/admin/products'); }
    catch (e) { setError(getError(e)); setSaving(false); }
  }
  if (loading) return <div className="admin-content"><div className="page-loading"><span className="spinner" /> Loading product…</div></div>;
  return <div className="admin-content"><AdminPageHeader eyebrow="Catalogue" title={isEdit ? 'Edit product' : 'Add a product'} copy="The details your customers need to make it theirs." />
    {error && <div className="form-error">{error}</div>}
    <form className="admin-form" onSubmit={submit}><section className="admin-panel admin-form-section"><h2>Product details</h2><div className="admin-form-grid">
      <label>Product name<input required minLength="2" maxLength="160" name="name" value={form.name} onChange={update} /></label><label>Brand<input name="brand" maxLength="80" value={form.brand} onChange={update} /></label>
      <label>Category<select required name="category" value={form.category} onChange={update}><option value="">Choose category</option>{categories.map((category) => <option value={category._id} key={category._id}>{category.name}</option>)}</select></label><span />
      <label className="wide-field">Description<textarea required maxLength="5000" rows="5" name="description" value={form.description} onChange={update} /></label>
    </div></section>
    <section className="admin-panel admin-form-section"><h2>Pricing & inventory</h2><div className="admin-form-grid"><label>Regular price (₹)<input type="number" required min="0" step="0.01" name="price" value={form.price} onChange={update} /></label><label>Discount price (₹)<input type="number" min="0" step="0.01" name="discountPrice" value={form.discountPrice} onChange={update} /></label><label>Stock quantity<input type="number" required min="0" step="1" name="stock" value={form.stock} onChange={update} /></label></div></section>
    <section className="admin-panel admin-form-section"><h2>Product images</h2><p>Upload images to your configured Cloudinary account. JPG, PNG or WebP, up to 5 MB each.</p><label className="upload-button"><input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={upload} disabled={uploading} />{uploading ? 'Uploading…' : 'Choose images'}</label><div className="image-url-list">{form.images.map((image, index) => <div key={`${image}-${index}`}><img src={image} alt="" /><span>{image.split('/').pop()}</span><button type="button" onClick={() => setForm((current) => ({ ...current, images: current.images.filter((_, itemIndex) => itemIndex !== index) }))}>Remove</button></div>)}</div></section>
    <section className="admin-panel admin-form-section"><h2>Specifications & visibility</h2><label>Specifications (JSON)<textarea rows="4" name="specificationsText" value={form.specificationsText} onChange={update} /></label><div className="checkbox-row"><label><input type="checkbox" name="featured" checked={form.featured} onChange={update} /> Feature this product</label><label><input type="checkbox" name="isActive" checked={form.isActive} onChange={update} /> Product is active</label></div></section>
    <div className="form-actions"><Link className="button button-outline" to="/admin/products">Cancel</Link><button className="button button-dark" disabled={saving}>{saving ? 'Saving…' : isEdit ? 'Save changes' : 'Create product'} <ArrowRight size={16} /></button></div></form>
  </div>;
}

function AdminCategories() {
  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState({ name: '', description: '', image: '' });
  const [editing, setEditing] = useState('');
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const notify = useNotice();
  async function load() { try { const { data } = await api.get('/categories/manage'); setCategories(data.categories || []); setError(''); } catch (e) { setError(getError(e)); } }
  useEffect(() => { load(); }, []);
  async function submit(event) {
    event.preventDefault(); setError('');
    try { if (editing) await api.put(`/categories/${editing}`, form); else await api.post('/categories', form); setForm({ name: '', description: '', image: '' }); setEditing(''); notify(editing ? 'Category updated' : 'Category added'); load(); }
    catch (e) { setError(getError(e)); }
  }
  async function uploadImage(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploading(true); setError('');
    try {
      const body = new FormData(); body.append('folder', 'categories'); body.append('images', file);
      const { data } = await api.post('/uploads/images', body, { headers: { 'Content-Type': 'multipart/form-data' } });
      setForm((current) => ({ ...current, image: data.urls[0] }));
      notify('Category image uploaded');
    } catch (e) { setError(getError(e)); }
    finally { setUploading(false); event.target.value = ''; }
  }
  async function remove(category) {
    if (!window.confirm(`Delete “${category.name}”? Products using this category must be moved first.`)) return;
    try { await api.delete(`/categories/${category._id}`); notify('Category deleted'); load(); } catch (e) { notify(getError(e)); }
  }
  return <div className="admin-content"><AdminPageHeader eyebrow="Organise your store" title="Categories" copy="Help customers find exactly what they’re looking for." />
    {error && <div className="form-error">{error}</div>}
    <div className="category-admin-layout"><form className="admin-panel category-form" onSubmit={submit}><h2>{editing ? 'Edit category' : 'Add a category'}</h2><label>Category name<input required minLength="2" maxLength="80" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label><label>Description<input maxLength="300" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label><label>Image URL<input type="url" value={form.image} onChange={(e) => setForm({ ...form, image: e.target.value })} placeholder="https://..." /></label><label className="upload-button"><input type="file" accept="image/jpeg,image/png,image/webp" onChange={uploadImage} disabled={uploading} />{uploading ? 'Uploading…' : 'Upload category image'}</label><div className="form-actions"><button className="button button-dark">{editing ? 'Save category' : 'Add category'}</button>{editing && <button className="button button-outline" type="button" onClick={() => { setEditing(''); setForm({ name: '', description: '', image: '' }); }}>Cancel</button>}</div></form>
      <div className="category-admin-list">{categories.map((category) => <div className="category-admin-item" key={category._id}>{category.image ? <img src={category.image} alt="" /> : <span className="category-admin-placeholder"><Smartphone /></span>}<div><b>{category.name}</b><small>{category.slug} · {category.productCount || 0} products</small></div><button onClick={() => { setEditing(category._id); setForm({ name: category.name, description: category.description || '', image: category.image || '' }); }}>Edit</button><button className="danger-text" onClick={() => remove(category)}>Delete</button></div>)}{!categories.length && <div className="admin-empty">No categories yet.</div>}</div></div>
  </div>;
}

const orderStatuses = ['Pending', 'Confirmed', 'Processing', 'Ready for Pickup', 'Shipped', 'Delivered', 'Cancelled'];

function AdminOrders() {
  const [orders, setOrders] = useState([]);
  const [selected, setSelected] = useState(null);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [error, setError] = useState('');
  const notify = useNotice();
  async function load() {
    try { const { data } = await api.get('/orders', { params: { status: status || undefined, search: search || undefined, from: from || undefined, to: to || undefined, limit: 100 } }); setOrders(data.orders || []); setError(''); }
    catch (e) { setError(getError(e)); }
  }
  useEffect(() => { load(); }, [status, search, from, to]);
  async function updateStatus(order, nextStatus) {
    try { await api.put(`/orders/${order._id}/status`, { status: nextStatus }); notify('Order status updated'); load(); }
    catch (e) { notify(getError(e)); }
  }
  return <div className="admin-content"><AdminPageHeader eyebrow="Keep things moving" title="Orders" copy="A little update goes a long way for your customers." />
    <div className="admin-toolbar"><label className="search-field"><Search size={17} /><input placeholder="Search order, name or mobile..." value={search} onChange={(e) => setSearch(e.target.value)} /></label><select value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All statuses</option>{orderStatuses.map((item) => <option key={item}>{item}</option>)}</select><label className="date-filter">From<input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label><label className="date-filter">To<input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label></div>
    {error && <div className="form-error">{error}</div>}
    <section className="admin-panel"><div className="admin-table-wrap"><table><thead><tr><th>Order</th><th>Customer</th><th>Items</th><th>Date</th><th>Total</th><th>Status</th><th /></tr></thead><tbody>
      {orders.map((order) => <tr key={order._id}><td><b>{order.orderId}</b><small className="table-subline">{order.fulfillment === 'pickup' ? 'Pickup' : 'Delivery'}</small></td><td>{order.customer?.name || order.customerName}<small className="table-subline">{order.customer?.mobile || order.mobile}</small></td><td>{order.items?.reduce((sum, item) => sum + item.quantity, 0) || 0}</td><td>{new Date(order.createdAt).toLocaleDateString('en-IN')}</td><td>{money(order.total)}</td><td><select className="status-select" aria-label={`Update status for ${order.orderId}`} value={order.status} onChange={(e) => updateStatus(order, e.target.value)}>{orderStatuses.map((item) => <option key={item}>{item}</option>)}</select></td><td><button className="table-action-link" onClick={() => setSelected(order)}>View details</button></td></tr>)}
    </tbody></table>{!orders.length && !error && <p className="admin-empty">No orders found.</p>}</div></section>
    {selected && <div className="modal-backdrop" onClick={() => setSelected(null)}><section className="customer-modal order-modal" onClick={(event) => event.stopPropagation()}><button className="modal-close" onClick={() => setSelected(null)} aria-label="Close"><X size={18} /></button><span className="eyebrow">Order details</span><h2>{selected.orderId}</h2><p>{new Date(selected.createdAt).toLocaleString('en-IN')} · <StatusPill status={selected.status} /></p><div className="order-customer-details"><b>{selected.customerName}</b><a href={`tel:${selected.mobile}`}>{selected.mobile}</a><span>{selected.fulfillment === 'pickup' ? 'Store pickup' : `Delivery: ${[selected.address, selected.city, selected.state, selected.pincode].filter(Boolean).join(', ') || 'Address not provided'}`}</span><span>Payment: {selected.paymentMethod === 'cash_at_store' ? 'Pay at pickup' : 'Cash on delivery'}</span>{selected.notes && <span>Note: {selected.notes}</span>}</div><h3>Items</h3>{selected.items.map((item) => <div className="history-row" key={item.product}><span>{item.name}<small>{money(item.unitPrice)} each × {item.quantity} · {selected.status === 'Cancelled' ? `Restocked ${item.quantity}` : `Reserved ${item.quantity}`}</small></span><b>{money(item.unitPrice * item.quantity)}</b></div>)}<div className="order-modal-total"><span>Total</span><b>{money(selected.total)}</b></div></section></div>}
  </div>;
}

function AdminCustomers() {
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);
  const [history, setHistory] = useState([]);
  const [error, setError] = useState('');
  useEffect(() => { api.get('/customers', { params: { search } }).then(({ data }) => { setCustomers(data.customers || []); setError(''); }).catch((e) => setError(getError(e))); }, [search]);
  async function showHistory(customer) {
    setSelected(customer);
    try { const { data } = await api.get(`/customers/${customer._id}`); setHistory(data.customer.orders || []); }
    catch (e) { setError(getError(e)); }
  }
  return <div className="admin-content"><AdminPageHeader eyebrow="The people who keep you going" title="Customers" copy="Get to know your regulars and their order history." />
    <div className="admin-toolbar"><label className="search-field"><Search size={17} /><input placeholder="Search customer name or mobile..." value={search} onChange={(e) => setSearch(e.target.value)} /></label></div>
    {error && <div className="form-error">{error}</div>}
    <section className="admin-panel"><div className="admin-table-wrap"><table><thead><tr><th>Customer</th><th>Mobile</th><th>Orders</th><th>Lifetime value</th><th>Last order</th><th /></tr></thead><tbody>{customers.map((customer) => <tr key={customer._id}><td><b>{customer.name}</b></td><td>{customer.mobile}</td><td>{customer.orderCount || 0}</td><td>{money(customer.totalSpent || 0)}</td><td>{customer.lastOrderAt ? new Date(customer.lastOrderAt).toLocaleDateString('en-IN') : '—'}</td><td><button className="table-action-link" onClick={() => showHistory(customer)}>Order history</button></td></tr>)}</tbody></table>{!customers.length && !error && <p className="admin-empty">Customers will appear here after their first order.</p>}</div></section>
    {selected && <div className="modal-backdrop" onClick={() => setSelected(null)}><section className="customer-modal" onClick={(event) => event.stopPropagation()}><button className="modal-close" onClick={() => setSelected(null)} aria-label="Close"><X size={18} /></button><span className="eyebrow">Customer</span><h2>{selected.name}</h2><p>{selected.mobile}</p><h3>Order history</h3>{history.length ? history.map((order) => <div className="history-row" key={order._id}><span>{order.orderId}<small>{new Date(order.createdAt).toLocaleDateString('en-IN')}</small></span><b>{money(order.total)}</b><StatusPill status={order.status} /></div>) : <p>No orders yet.</p>}</section></div>}
  </div>;
}

function AdminSettings() {
  const [form, setForm] = useState({ name: '', logo: '', address: '', phone: '', whatsapp: '', email: '', hours: '', mapUrl: '', instagram: '', facebook: '' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [error, setError] = useState('');
  const notify = useNotice();
  useEffect(() => { api.get('/shop/settings').then(({ data }) => setForm((current) => ({ ...current, ...(data.settings || {}) }))).catch((e) => setError(getError(e))).finally(() => setLoading(false)); }, []);
  function update(event) { setForm((current) => ({ ...current, [event.target.name]: event.target.value })); }
  async function uploadLogo(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true); setError('');
    try {
      const body = new FormData(); body.append('folder', 'settings'); body.append('images', file);
      const { data } = await api.post('/uploads/images', body, { headers: { 'Content-Type': 'multipart/form-data' } });
      setForm((current) => ({ ...current, logo: data.urls[0] }));
      notify('Shop logo uploaded');
    } catch (e) { setError(getError(e)); }
    finally { setUploadingLogo(false); event.target.value = ''; }
  }
  async function submit(event) {
    event.preventDefault(); setSaving(true); setError('');
    try { const { data } = await api.put('/shop/settings', form); setForm((current) => ({ ...current, ...data.settings })); notify('Shop details saved'); }
    catch (e) { setError(getError(e)); }
    finally { setSaving(false); }
  }
  if (loading) return <div className="admin-content"><div className="page-loading"><span className="spinner" /> Loading settings…</div></div>;
  return <div className="admin-content"><AdminPageHeader eyebrow="The details that make you, you" title="Shop settings" copy="Keep your store information up to date for your customers." />
    {error && <div className="form-error">{error}</div>}
    <form className="admin-form" onSubmit={submit}><section className="admin-panel admin-form-section"><h2>Store information</h2><div className="admin-form-grid"><label>Shop name<input required maxLength="120" name="name" value={form.name} onChange={update} /></label><label>Logo URL<input type="url" name="logo" value={form.logo} onChange={update} placeholder="https://..." /></label><label className="upload-button"><input type="file" accept="image/jpeg,image/png,image/webp" onChange={uploadLogo} disabled={uploadingLogo} />{uploadingLogo ? 'Uploading…' : 'Upload shop logo'}</label><label className="wide-field">Address<textarea rows="3" maxLength="500" name="address" value={form.address} onChange={update} /></label><label>Phone<input name="phone" maxLength="30" value={form.phone} onChange={update} /></label><label>WhatsApp number<input name="whatsapp" maxLength="30" value={form.whatsapp} onChange={update} /></label><label>Contact email<input type="email" name="email" value={form.email} onChange={update} /></label><label>Opening hours<input maxLength="200" name="hours" value={form.hours} onChange={update} /></label></div></section>
      <section className="admin-panel admin-form-section"><h2>Online & directions</h2><div className="admin-form-grid"><label className="wide-field">Google Maps embed URL<input type="url" name="mapUrl" value={form.mapUrl} onChange={update} placeholder="https://www.google.com/maps/embed?..." /><small>Use the Embed a map URL from Google Maps.</small></label><label>Instagram URL<input type="url" name="instagram" value={form.instagram} onChange={update} /></label><label>Facebook URL<input type="url" name="facebook" value={form.facebook} onChange={update} /></label></div></section>
      <div className="form-actions"><button className="button button-dark" disabled={saving}>{saving ? 'Saving…' : 'Save shop details'} <Check size={16} /></button></div>
    </form>
  </div>;
}

export default App;
