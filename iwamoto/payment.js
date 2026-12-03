/**
 * 決済アダプタ（クレジットカード / PayPay 対応）
 *
 * GitHub Pages は静的ホスティングのため、本番でリアルマネー決済を行う場合は
 * PAYMENT_CONFIG.mode を 'api' に変更し、apiEndpoint にサーバーレス関数
 * （Cloudflare Workers + Stripe Checkout / PayPay API 等）のURLを設定してください。
 */
const PAYMENT_CONFIG = {
  mode: 'demo', // 'demo' | 'api'
  apiEndpoint: '', // 例: 'https://your-worker.your-subdomain.workers.dev/create-checkout'
};

const BILLING_PACKS = [
  {
    id: 'gem_60',
    name: 'お試しダイヤパック',
    desc: 'ダイヤ x60 + コイン x200',
    priceYen: 160,
    gems: 60,
    coins: 200,
  },
  {
    id: 'gem_220',
    name: 'お得ダイヤパック',
    desc: 'ダイヤ x220 + コイン x800',
    priceYen: 480,
    gems: 220,
    coins: 800,
  },
  {
    id: 'gem_600',
    name: 'メガダイヤパック',
    desc: 'ダイヤ x600 + コイン x2,500',
    priceYen: 980,
    gems: 600,
    coins: 2500,
  },
];

/**
 * 決済を開始する
 * @param {object} pack BILLING_PACKS の要素
 * @param {'card'|'paypay'} method 支払い方法
 * @returns {Promise<{ok: boolean, redirected?: boolean, gems?: number, coins?: number, message?: string}>}
 */
async function startPayment(pack, method) {
  const methodLabel = method === 'paypay' ? 'PayPay' : 'クレジットカード';

  if (PAYMENT_CONFIG.mode === 'api' && PAYMENT_CONFIG.apiEndpoint) {
    try {
      const res = await fetch(PAYMENT_CONFIG.apiEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          packId: pack.id,
          paymentMethod: method, // 'card' または 'paypay'
          successUrl: `${window.location.origin}${window.location.pathname}?paid_pack=${pack.id}`,
          cancelUrl: `${window.location.origin}${window.location.pathname}`,
        }),
      });
      if (!res.ok) {
        return { ok: false, message: `${methodLabel} 決済セッションの作成に失敗しました。` };
      }
      const data = await res.json();
      if (data.checkoutUrl) {
        window.location.href = data.checkoutUrl;
        return { ok: true, redirected: true };
      }
      return { ok: false, message: '決済URLが返却されませんでした。' };
    } catch (err) {
      return { ok: false, message: `通信エラー: ${err.message}` };
    }
  }

  // デモ決済モード（テスト用）
  const confirmed = confirm(
    `【デモ決済: ${methodLabel}】\n${pack.name}（¥${pack.priceYen}）を購入しますか？\n付与: 💎+${pack.gems} / 🪙+${pack.coins}`
  );
  if (!confirmed) {
    return { ok: false, message: 'キャンセルしました。' };
  }

  return {
    ok: true,
    gems: pack.gems,
    coins: pack.coins,
    message: `${methodLabel} で ${pack.name} を購入しました！`,
  };
}
