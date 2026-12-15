import { useCallback, useEffect, useState } from 'react';
import { calculateOrderTotal, formatBRL, itemsSubtotal, roundMoney } from './orderTotal.js';

const API = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const tokenKey = 'deliverylinkhub_session';
const PEDIDOS_POR_PAGINA = 10;

const STATUS_PEDIDO = {
  pending: 'Pendente',
  ready: 'Pronto',
  dispatched: 'Despachado',
  on_the_way: 'A caminho',
  delivered: 'Entregue',
  cancelled: 'Cancelado',
};
const statusPedido = status => STATUS_PEDIDO[status] || status;

// As mensagens de erro da API vêm em inglês; a tela mostra sempre português.
const traduzirErro = (message, status) => {
  const texto = String(message || '');
  if (/email or password is incorrect/i.test(texto)) return 'E-mail ou senha incorretos.';
  if (/phone or password is incorrect/i.test(texto)) return 'Telefone ou senha incorretos.';
  if (/authentication required|session expired|account session is inactive|courier session is inactive/i.test(texto)) {
    return 'Sua sessão expirou. Entre novamente.';
  }
  if (/commerce is inactive/i.test(texto)) return 'Este comércio está inativo. Fale com o suporte.';
  if (/access denied/i.test(texto)) return 'Você não tem permissão para fazer isso.';
  if (/tracking link not found/i.test(texto)) return 'Link de rastreio não encontrado. Confira o link recebido.';
  if (/order is not available for dispatch/i.test(texto)) return 'Este pedido não está mais disponível para despacho.';
  if (/order is not available for cancellation/i.test(texto)) return 'Este pedido não pode mais ser cancelado.';
  if (/order is not available for this status/i.test(texto)) return 'Este pedido não está na etapa para essa mudança.';
  if (/courier not found/i.test(texto)) return 'Entregador não encontrado neste comércio.';
  if (/invalid order total/i.test(texto)) return 'O total não bate com os itens mais a taxa de entrega. Confira os valores.';
  if (/already exists/i.test(texto)) return 'Já existe um cadastro com esses dados.';
  if (/password must contain/i.test(texto)) return 'A senha precisa ter pelo menos 12 caracteres.';
  if (/invalid/i.test(texto)) return 'Confira os dados preenchidos e tente novamente.';
  if (/not found/i.test(texto)) return 'Não encontrado.';
  if (status === 429) return 'Muitas tentativas. Aguarde um pouco e tente novamente.';
  return `Não foi possível concluir. Tente novamente${status ? ` (erro ${status})` : ''}.`;
};

const readSession = () => {
  try {
    return JSON.parse(localStorage.getItem(tokenKey) || 'null');
  } catch {
    return null;
  }
};

async function request(path, { token, ...options } = {}) {
  let response;
  try {
    response = await fetch(`${API}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options?.headers,
      },
    });
  } catch {
    throw new Error('Não foi possível falar com o servidor. Confira sua conexão e tente novamente.');
  }
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(traduzirErro(body.message, response.status));
  }
  return response.status === 204 ? null : response.json();
}

function Login({ onLogin, onError }) {
  const [entregador, setEntregador] = useState(false);
  const [manual, setManual] = useState(false);
  const [entrando, setEntrando] = useState('');
  const entrar = async (path, payload) => {
    const session = await request(path, { method: 'POST', body: JSON.stringify(payload) });
    onLogin(session);
  };
  // Demonstração: um toque entra no comércio de exemplo, sem digitar nada.
  const entrarDemo = async papel => {
    setEntrando(papel);
    try {
      if (papel === 'lojista') {
        await entrar('/auth/login', { email: 'demo@deliverylinkhub.local', password: 'demo12345678' });
      } else {
        await entrar('/courier/login', { phone: '(19) 98888-0001', password: 'demo12345678' });
      }
    } catch (error) {
      onError(error.message);
      setEntrando('');
    }
  };
  const submit = async event => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      await entrar(entregador ? '/courier/login' : '/auth/login', entregador
        ? { phone: form.get('phone'), password: form.get('password') }
        : { email: form.get('email'), password: form.get('password') });
    } catch (error) {
      onError(error.message);
    }
  };
  if (!manual) {
    return <main className="login-shell"><section className="panel form">
      <p className="eyebrow">ENTREGAS DO SEU COMÉRCIO</p><h1>DeliveryLinkHub</h1>
      <p className="muted">Teste agora com o comércio de demonstração: lance pedidos, despache o entregador e acompanhe pelo link de rastreio.</p>
      <button type="button" disabled={Boolean(entrando)} onClick={() => entrarDemo('lojista')}>
        {entrando === 'lojista' ? 'Entrando…' : 'Entrar como lojista'}
      </button>
      <button type="button" className="secondary" disabled={Boolean(entrando)} onClick={() => entrarDemo('entregador')}>
        {entrando === 'entregador' ? 'Entrando…' : 'Entrar como entregador'}
      </button>
      <button type="button" className="link-button" onClick={() => setManual(true)}>Entrar com e-mail e senha</button>
    </section></main>;
  }
  return <main className="login-shell"><form className="panel form" onSubmit={submit}>
    <p className="eyebrow">ENTREGAS DO SEU COMÉRCIO</p><h1>DeliveryLinkHub</h1>
    <p className="muted">{entregador
      ? 'Entre com o telefone cadastrado pelo comércio.'
      : 'Entre para lançar pedidos, despachar entregadores e acompanhar as entregas.'}</p>
    {entregador
      ? <label>Telefone<input name="phone" type="tel" autoComplete="username" required /></label>
      : <label>E-mail<input name="email" type="email" autoComplete="username" required /></label>}
    <label>Senha<input name="password" type="password" autoComplete="current-password" required /></label>
    <button>Entrar</button>
    <button type="button" className="secondary" onClick={() => setEntregador(value => !value)}>
      {entregador ? 'Sou o comércio' : 'Sou entregador'}
    </button>
    <button type="button" className="link-button" onClick={() => setManual(false)}>Voltar para a demonstração</button>
  </form></main>;
}

function Rastreio({ token }) {
  const [tracking, setTracking] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    const load = () => request(`/tracking/${encodeURIComponent(token)}`)
      .then(data => { if (active) { setTracking(data); setError(''); } })
      .catch(reason => { if (active) setError(reason.message); });
    void load();
    const timer = window.setInterval(load, 15000);
    return () => { active = false; window.clearInterval(timer); };
  }, [token]);
  const formatarData = valor => (valor
    ? new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(valor))
    : '');
  return <main className="tracking-shell"><section className="panel">
    <p className="eyebrow">ACOMPANHE SUA ENTREGA</p><h1>{tracking?.commerceName || 'Sua entrega'}</h1>
    {error ? <p role="alert">{error}</p> : tracking ? <>
      <p className="status">{statusPedido(tracking.status)}</p>
      <ol>{tracking.statusHistory.map((item, index) => (
        <li key={`${item.status}-${index}`}>{statusPedido(item.status)}{item.at ? ` — ${formatarData(item.at)}` : ''}</li>
      ))}</ol>
      <p className="muted">Esta página atualiza sozinha a cada 15 segundos.</p>
    </> : <p>Carregando o andamento da entrega…</p>}
  </section></main>;
}

const itemVazio = () => ({ description: '', quantity: 1, unitPrice: '' });

function NovoPedido({ commerce, busy, onCreate }) {
  const taxaPadrao = commerce?.defaultDeliveryFee ?? 0;
  const [cliente, setCliente] = useState({ name: '', phone: '', address: '' });
  const [items, setItems] = useState([itemVazio()]);
  const [deliveryFee, setDeliveryFee] = useState(taxaPadrao);
  const subtotal = itemsSubtotal(items);
  const total = calculateOrderTotal(items, deliveryFee);

  const alterarItem = (index, campo, valor) => {
    setItems(atual => atual.map((item, i) => (i === index ? { ...item, [campo]: valor } : item)));
  };
  const removerItem = index => {
    setItems(atual => (atual.length > 1 ? atual.filter((_, i) => i !== index) : atual));
  };
  const submit = async event => {
    event.preventDefault();
    const ok = await onCreate({
      customer: {
        name: cliente.name.trim(),
        phone: cliente.phone.trim(),
        address: cliente.address.trim(),
      },
      items: items.map(item => ({
        description: item.description.trim(),
        quantity: Number(item.quantity),
        unitPrice: roundMoney(item.unitPrice),
      })),
      // Total sempre calculado na tela: itens + taxa, sem digitar à mão.
      total,
      deliveryFee: roundMoney(deliveryFee),
    });
    if (ok) {
      setCliente({ name: '', phone: '', address: '' });
      setItems([itemVazio()]);
      setDeliveryFee(taxaPadrao);
    }
  };

  return <section className="panel">
    <h2>Novo pedido de entrega</h2>
    <p className="muted">Lance o pedido que chegou por telefone ou WhatsApp. O total é calculado automaticamente.</p>
    <form className="form" onSubmit={submit}>
      <div className="form grid">
        <label>Nome do cliente<input value={cliente.name} onChange={e => setCliente({ ...cliente, name: e.target.value })} required maxLength="160" /></label>
        <label>Telefone do cliente<input value={cliente.phone} onChange={e => setCliente({ ...cliente, phone: e.target.value })} type="tel" required maxLength="30" /></label>
        <label>Endereço de entrega<input value={cliente.address} onChange={e => setCliente({ ...cliente, address: e.target.value })} required maxLength="500" /></label>
      </div>
      <h3>Itens do pedido</h3>
      {items.map((item, index) => <div className="item-row" key={index}>
        <label>Item<input value={item.description} onChange={e => alterarItem(index, 'description', e.target.value)} required maxLength="240" placeholder="Ex.: Pizza grande" /></label>
        <label>Quantidade<input value={item.quantity} onChange={e => alterarItem(index, 'quantity', e.target.value)} type="number" min="0.001" step="0.001" required /></label>
        <label>Preço unitário (R$)<input value={item.unitPrice} onChange={e => alterarItem(index, 'unitPrice', e.target.value)} type="number" min="0" step="0.01" required placeholder="0,00" /></label>
        <p className="item-subtotal">{formatBRL(itemsSubtotal([item]))}</p>
        <button type="button" className="secondary" disabled={busy || items.length === 1} onClick={() => removerItem(index)}>Remover</button>
      </div>)}
      <div>
        <button type="button" className="secondary" disabled={busy} onClick={() => setItems(atual => [...atual, itemVazio()])}>Adicionar outro item</button>
      </div>
      <div className="form grid">
        <label>Taxa de entrega (R$)<input value={deliveryFee} onChange={e => setDeliveryFee(e.target.value)} type="number" min="0" step="0.01" required /></label>
      </div>
      <div className="order-total" aria-live="polite">
        <p>Subtotal dos itens: <strong>{formatBRL(subtotal)}</strong></p>
        <p>Taxa de entrega: <strong>{formatBRL(deliveryFee)}</strong></p>
        <p className="order-total-final">Total do pedido: <strong>{formatBRL(total)}</strong></p>
      </div>
      <button disabled={busy}>Lançar pedido</button>
    </form>
  </section>;
}

function Hub({ session, onLogout, onError }) {
  const [orders, setOrders] = useState([]);
  const [orderMeta, setOrderMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [consulta, setConsulta] = useState({ search: '', status: '', page: 1 });
  const [buscaTexto, setBuscaTexto] = useState('');
  const [statusFiltro, setStatusFiltro] = useState('');
  const [couriers, setCouriers] = useState([]);
  const [tenants, setTenants] = useState([]);
  const [commerce, setCommerce] = useState(null);
  const [credential, setCredential] = useState(null);
  const [courierSelection, setCourierSelection] = useState({});
  const [busy, setBusy] = useState(false);

  const carregarPedidos = useCallback(async (consultaAtual = consulta) => {
    const params = new URLSearchParams({
      page: String(consultaAtual.page),
      limit: String(PEDIDOS_POR_PAGINA),
    });
    if (consultaAtual.search) params.set('search', consultaAtual.search);
    if (consultaAtual.status) params.set('status', consultaAtual.status);
    const orderData = await request(`/tenant/orders?${params.toString()}`, { token: session.token });
    setOrders(orderData.orders || []);
    setOrderMeta({
      page: orderData.page || consultaAtual.page,
      totalPages: orderData.totalPages || 1,
      total: orderData.total ?? (orderData.orders || []).length,
    });
  }, [session, consulta]);

  const reload = useCallback(async () => {
    if (session.user.role === 'tenant_admin') {
      const [, courierData, commerceData] = await Promise.all([
        carregarPedidos(),
        request('/tenant/couriers', { token: session.token }),
        request('/tenant/configuration', { token: session.token }),
      ]);
      setCouriers(courierData.couriers);
      setCommerce(commerceData);
    } else if (session.user.role === 'platform_admin') {
      const tenantData = await request('/platform/tenants', { token: session.token });
      setTenants(tenantData.tenants);
    }
  }, [session, carregarPedidos]);

  useEffect(() => {
    reload().catch(error => onError(error.message));
    // A consulta de pedidos recarrega no efeito abaixo; aqui é a carga inicial.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);

  useEffect(() => {
    if (session.user.role !== 'tenant_admin') return;
    carregarPedidos(consulta).catch(error => onError(error.message));
  }, [consulta, session, carregarPedidos, onError]);

  const perform = async action => {
    setBusy(true);
    try {
      await action();
      await reload();
      onError('');
      return true;
    } catch (error) {
      onError(error.message);
      return false;
    } finally {
      setBusy(false);
    }
  };
  const createOrder = payload => perform(async () => {
    await request('/tenant/orders', { token: session.token, method: 'POST', body: JSON.stringify(payload) });
    setConsulta(atual => ({ ...atual, page: 1 }));
  });
  const buscarPedidos = event => {
    event.preventDefault();
    setConsulta({ search: buscaTexto.trim(), status: statusFiltro, page: 1 });
  };
  const limparBusca = () => {
    setBuscaTexto('');
    setStatusFiltro('');
    setConsulta({ search: '', status: '', page: 1 });
  };
  const createCourier = event => {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(event.currentTarget);
    void perform(async () => {
      await request('/tenant/couriers', { token: session.token, method: 'POST', body: JSON.stringify(Object.fromEntries(form)) });
      formElement.reset();
    });
  };
  const createTenant = event => {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(event.currentTarget);
    void perform(async () => {
      await request('/platform/tenants', { token: session.token, method: 'POST', body: JSON.stringify(Object.fromEntries(form)) });
      formElement.reset();
    });
  };
  const updateCommerce = event => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void perform(async () => {
      await request('/tenant/configuration', { token: session.token, method: 'PUT', body: JSON.stringify({
        name: form.get('name'),
        phone: form.get('phone'),
        address: form.get('address'),
        defaultDeliveryFee: Number(form.get('defaultDeliveryFee')),
      }) });
    });
  };
  const toggleTenant = tenant => {
    void perform(() => request(`/platform/tenants/${tenant._id}`, {
      token: session.token,
      method: 'PATCH',
      body: JSON.stringify({ active: !tenant.active }),
    }));
  };
  const issueCredential = tenant => {
    void perform(async () => {
      const result = await request(`/platform/tenants/${tenant._id}/integration-credentials`, { token: session.token, method: 'POST' });
      setCredential({ tenantName: tenant.name, ...result });
    });
  };
  const revokeCredential = () => {
    if (!credential) return;
    void perform(async () => {
      await request(`/platform/integration-credentials/${credential.credentialId}`, { token: session.token, method: 'DELETE' });
      setCredential(null);
    });
  };
  const dispatch = order => {
    const courierId = courierSelection[order._id];
    if (!courierId) return;
    void perform(() => request(`/tenant/orders/${order._id}/dispatch`, {
      token: session.token,
      method: 'POST',
      body: JSON.stringify({ courierId }),
    }));
  };
  const cancelOrder = order => {
    if (!window.confirm(`Cancelar a entrega de ${order.customer.name}?`)) return;
    void perform(() => request(`/tenant/orders/${order._id}/cancel`, { token: session.token, method: 'POST' }));
  };

  return <main className="shell">
    <header className="topbar"><div><p className="eyebrow">ENTREGAS DO SEU COMÉRCIO</p><h1>DeliveryLinkHub</h1></div><button className="secondary" onClick={onLogout}>Sair</button></header>
    {session.user.role === 'platform_admin' ? <section className="panel">
      <h2>Cadastrar comércio</h2>
      <form className="form grid" onSubmit={createTenant}>
        <label>Nome do comércio<input name="name" required maxLength="160" /></label><label>Identificador do comércio<input name="slug" required pattern="[a-z0-9]+(-[a-z0-9]+)*" /></label>
        <label>Telefone<input name="phone" type="tel" required maxLength="30" /></label><label>Endereço<input name="address" required maxLength="500" /></label>
        <label>Taxa de entrega padrão (R$)<input name="defaultDeliveryFee" type="number" min="0" step="0.01" defaultValue="0" required /></label>
        <label>E-mail do administrador<input name="adminEmail" type="email" required /></label><label>Senha do administrador<input name="adminPassword" type="password" required minLength="12" /></label>
        <button disabled={busy}>Cadastrar comércio</button>
      </form>
      <h2>Comércios</h2>
      {tenants.length === 0 ? <p className="muted">Nenhum comércio cadastrado ainda.</p> : <ul>{tenants.map(tenant => <li key={tenant._id}>
        {tenant.name} · {tenant.slug} · {tenant.active ? 'ativo' : 'inativo'}
        <button className="secondary inline-button" disabled={busy || !tenant.active} onClick={() => issueCredential(tenant)}>Emitir chave de integração</button>
        <button className="secondary inline-button" disabled={busy} onClick={() => toggleTenant(tenant)}>{tenant.active ? 'Desativar' : 'Reativar'}</button>
      </li>)}</ul>}
      {credential && <div className="credential" role="status">
        <strong>Copie esta chave de {credential.tenantName}. Ela só aparece uma vez.</strong>
        <code>{credential.apiKey}</code>
        <button className="secondary" disabled={busy} onClick={revokeCredential}>Revogar chave</button>
      </div>}
      <p className="muted">As chaves de integração ficam guardadas só como resumo e valem apenas para um comércio ativo.</p>
    </section> : session.user.role === 'courier' ? <Entregador session={session} onError={onError} /> : <>
      {commerce && <section className="panel"><h2>Dados do comércio</h2>
        <form className="form grid" onSubmit={updateCommerce}>
          <label>Nome<input name="name" defaultValue={commerce.name} required maxLength="160" /></label>
          <label>Telefone<input name="phone" type="tel" defaultValue={commerce.phone} required maxLength="30" /></label>
          <label>Endereço<input name="address" defaultValue={commerce.address} required maxLength="500" /></label>
          <label>Taxa de entrega padrão (R$)<input name="defaultDeliveryFee" type="number" min="0" step="0.01" defaultValue={commerce.defaultDeliveryFee} required /></label>
          <button disabled={busy}>Salvar dados</button>
        </form>
      </section>}
      <NovoPedido key={commerce?._id || 'sem-comercio'} commerce={commerce} busy={busy} onCreate={createOrder} />
      <section className="columns">
        <div className="panel"><h2>Entregadores</h2>
          <form className="form grid" onSubmit={createCourier}>
            <label>Nome<input name="name" required maxLength="160" /></label><label>Telefone<input name="phone" type="tel" required maxLength="30" /></label>
            <label>Senha temporária<input name="password" type="password" required minLength="12" /></label><button disabled={busy}>Adicionar entregador</button>
          </form>
          {couriers.length === 0
            ? <p className="muted">Nenhum entregador cadastrado. Cadastre o primeiro acima para poder despachar pedidos.</p>
            : <ul>{couriers.map(courier => <li key={courier._id}>{courier.name} · {courier.phone} · {!courier.active ? 'inativo' : courier.available ? 'disponível' : 'indisponível'}</li>)}</ul>}
        </div>
        <div className="panel"><h2>Pedidos</h2>
          <form className="filters" onSubmit={buscarPedidos}>
            <label>Buscar cliente ou telefone<input value={buscaTexto} onChange={e => setBuscaTexto(e.target.value)} maxLength="160" placeholder="Ex.: Maria ou 99999" /></label>
            <label>Status<select value={statusFiltro} onChange={e => setStatusFiltro(e.target.value)}>
              <option value="">Todos os status</option>
              {Object.entries(STATUS_PEDIDO).map(([valor, rotulo]) => <option key={valor} value={valor}>{rotulo}</option>)}
            </select></label>
            <button disabled={busy}>Buscar</button>
            <button type="button" className="secondary" disabled={busy} onClick={limparBusca}>Limpar</button>
          </form>
          {orders.length === 0
            ? <p className="muted">Nenhum pedido encontrado. Lance um pedido acima ou ajuste a busca.</p>
            : orders.map(order => <article className="order" key={order._id}>
              <div><strong>{order.customer.name}</strong><span className="status">{statusPedido(order.status)}</span></div>
              <p>{order.customer.phone} · {order.customer.address}</p>
              <ul className="items-list">{(order.items || []).map((item, index) => (
                <li key={index}>{item.quantity} × {item.description} — {formatBRL(item.quantity * item.unitPrice)}</li>
              ))}</ul>
              <p>Total {formatBRL(order.total)} · taxa de entrega {formatBRL(order.deliveryFee)}</p>
              <a href={`/tracking/${order.trackingToken}`} target="_blank" rel="noreferrer">Link de rastreio do cliente</a>
              {order.status === 'ready' && <div className="dispatch">
                <select aria-label={`Entregador para ${order.customer.name}`} value={courierSelection[order._id] || ''} onChange={event => setCourierSelection(current => ({ ...current, [order._id]: event.target.value }))}>
                  <option value="">Escolha o entregador</option>
                  {couriers.filter(courier => courier.active && courier.available).map(courier => <option key={courier._id} value={courier._id}>{courier.name}</option>)}
                </select>
                <button className="secondary" disabled={busy || !courierSelection[order._id]} onClick={() => dispatch(order)}>Despachar</button>
              </div>}
              {['pending', 'ready'].includes(order.status) && <button className="secondary" disabled={busy} onClick={() => cancelOrder(order)}>Cancelar pedido</button>}
            </article>)}
          <nav className="pagination" aria-label="Páginas de pedidos">
            <button type="button" className="secondary" disabled={busy || orderMeta.page <= 1}
              onClick={() => setConsulta(atual => ({ ...atual, page: Math.max(1, atual.page - 1) }))}>Anterior</button>
            <span>Página {orderMeta.page} de {orderMeta.totalPages} · {orderMeta.total} pedido(s)</span>
            <button type="button" className="secondary" disabled={busy || orderMeta.page >= orderMeta.totalPages}
              onClick={() => setConsulta(atual => ({ ...atual, page: atual.page + 1 }))}>Próxima</button>
          </nav>
        </div>
      </section>
    </>}
  </main>;
}

function Entregador({ session, onError }) {
  const [orders, setOrders] = useState([]);
  const [available, setAvailable] = useState(true);
  const reload = useCallback(async () => {
    const [orderData, profile] = await Promise.all([
      request('/courier/orders', { token: session.token }),
      request('/courier/profile', { token: session.token }),
    ]);
    setOrders(orderData.orders);
    setAvailable(profile.available);
  }, [session]);
  useEffect(() => { reload().catch(error => onError(error.message)); }, [reload, onError]);
  const update = (order, status) => request(`/courier/orders/${order._id}/status`, {
    token: session.token,
    method: 'POST',
    body: JSON.stringify({ status }),
  }).then(reload).catch(error => onError(error.message));
  const toggleAvailability = async () => {
    try {
      const response = await request('/courier/availability', { token: session.token, method: 'PATCH', body: JSON.stringify({ available: !available }) });
      setAvailable(response.available);
      onError('');
    } catch (error) {
      onError(error.message);
    }
  };
  return <section className="panel">
    <div className="courier-heading"><h2>Minhas entregas</h2>
      <button className="secondary" onClick={toggleAvailability}>{available ? 'Ficar indisponível' : 'Ficar disponível'}</button>
    </div>
    <p className="muted">{available ? 'Você está disponível para novas entregas.' : 'Você está indisponível e não aparece para novos despachos.'}</p>
    {orders.length === 0
      ? <p className="muted">Nenhuma entrega atribuída a você agora.</p>
      : orders.map(order => <article className="order" key={order._id}>
        <div><strong>{order.customer.name}</strong><span className="status">{statusPedido(order.status)}</span></div>
        <p>{order.customer.phone} · {order.customer.address}</p>
        <ul className="items-list">{(order.items || []).map((item, index) => (
          <li key={index}>{item.quantity} × {item.description}</li>
        ))}</ul>
        <p>Total do pedido {formatBRL(order.total)}</p>
        {order.status === 'dispatched' && <button onClick={() => update(order, 'on_the_way')}>Saí para entregar</button>}
        {order.status === 'on_the_way' && <button onClick={() => update(order, 'delivered')}>Confirmar entrega</button>}
      </article>)}
  </section>;
}

export default function App() {
  const [session, setSession] = useState(readSession);
  const [error, setError] = useState('');
  const trackingToken = window.location.pathname.startsWith('/tracking/')
    ? window.location.pathname.slice('/tracking/'.length)
    : null;
  if (trackingToken) return <Rastreio token={trackingToken} />;
  const login = value => {
    localStorage.setItem(tokenKey, JSON.stringify(value));
    setSession(value);
    setError('');
  };
  const logout = () => {
    const activeSession = session;
    localStorage.removeItem(tokenKey);
    setSession(null);
    const endpoint = activeSession.user.role === 'courier' ? '/courier/logout' : '/auth/logout';
    void request(endpoint, { token: activeSession.token, method: 'POST' })
      .then(() => setError(''))
      .catch(() => setError('Você saiu neste aparelho, mas o servidor não confirmou o encerramento da sessão. Ela continua válida até expirar.'));
  };
  return <>
    {error && <p className="toast" role="alert">{error}</p>}
    {session ? <Hub key={session.user.role} session={session} onLogout={logout} onError={setError} /> : <Login onLogin={login} onError={setError} />}
  </>;
}
