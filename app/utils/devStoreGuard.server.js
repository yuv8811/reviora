/**
 * Set to `true` to block development stores from accessing the app.
 * Set to `false` to allow all development stores.
 */
export const BLOCK_DEV_STORES = true;

/**
 * Add store primary domains here (e.g. "my-dev-store.myshopify.com")
 * to allow the app on specific development stores for testing.
 */
export const ALLOWED_DEV_STORES = [
  // "heritage-dev-3.myshopify.com",
];

const SHOP_PLAN_QUERY = `#graphql
  query CheckShopPlan {
    shop {
      plan {
        displayName
        partnerDevelopment
        shopifyPlus
      }
    }
  }
`;

/**
 * Checks whether a shop domain is explicitly allowlisted for testing.
 *
 * @param {string} shop
 * @returns {boolean}
 */
export function isAllowedDevStore(shop) {
  if (!shop) return false;
  const normalized = shop.trim().toLowerCase();
  return ALLOWED_DEV_STORES.some((s) => s.trim().toLowerCase() === normalized);
}

/**
 * Fetches the shop's Shopify plan details (`displayName`, `partnerDevelopment`, `shopifyPlus`)
 * and determines whether the store is a development store.
 *
 * @param {object} admin - Authenticated Shopify Admin GraphQL client
 * @returns {Promise<{ isDevStore: boolean, planName: string | null, partnerDevelopment: boolean, isShopifyPlus: boolean }>}
 */
export async function getShopPlanInfo(admin) {
  try {
    const response = await admin.graphql(SHOP_PLAN_QUERY);
    const json = await response.json();
    const plan = json?.data?.shop?.plan;

    const partnerDevelopment = Boolean(plan?.partnerDevelopment);
    const planName = plan?.displayName || null;
    const isShopifyPlus = Boolean(plan?.shopifyPlus);

    const isDevStore =
      partnerDevelopment ||
      (typeof planName === "string" && planName.toLowerCase().includes("development"));

    return {
      isDevStore,
      planName,
      partnerDevelopment,
      isShopifyPlus,
    };
  } catch (error) {
    console.error("[DevStoreGuard] Failed to check shop plan:", error);
    return {
      isDevStore: false,
      planName: null,
      partnerDevelopment: false,
      isShopifyPlus: false,
    };
  }
}

/**
 * Checks whether the current shop should be blocked as a development store.
 * Returns `false` when `BLOCK_DEV_STORES` is disabled or the shop is in `ALLOWED_DEV_STORES`.
 *
 * @param {object} admin - Authenticated Shopify Admin GraphQL client
 * @param {string} [shop] - Store primary domain
 * @returns {Promise<boolean>}
 */
export async function isDevelopmentStore(admin, shop) {
  if (!BLOCK_DEV_STORES || isAllowedDevStore(shop)) {
    return false;
  }

  const { isDevStore } = await getShopPlanInfo(admin);
  return isDevStore;
}
