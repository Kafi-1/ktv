/* =====================================================================
   AD ADAPTER
   ---------------------------------------------------------------------
   No advertising provider is configured yet. Reward steps use the
   countdown fallback until a real JuicyAds placement or supported
   rewarded-ad integration is supplied.
   ===================================================================== */

const AdAdapter = (function () {
  // ============ EDIT THIS CONFIG ============
  const AD_CONFIG = {
    provider: 'timer',
    usePopunder: false,
    adsterraDirectLink: '',
    stepSeconds: 25,
    openAdEveryStep: false,
  };
  // ==========================================

  function isConfigured() {
    if (AD_CONFIG.provider === 'timer') return true;
    if (AD_CONFIG.provider === 'adsterra') return AD_CONFIG.usePopunder || !!AD_CONFIG.adsterraDirectLink;
    if (AD_CONFIG.provider === 'verified') return !!VERIFIED.isReady();
    return false;
  }

  // Runs one step. Returns a Promise that resolves { verified, step } when done,
  // or rejects with an Error if the ad/network is unavailable.
  // callbacks: onTick(secondsLeft), onAdOpened()
  function runStep(opts) {
    opts = opts || {};
    const stepIndex = opts.stepIndex || 0;
    const onTick = typeof opts.onTick === 'function' ? opts.onTick : function () {};
    const onAdOpened = typeof opts.onAdOpened === 'function' ? opts.onAdOpened : function () {};

    // Verified network path (real completion callback) — see bottom.
    if (AD_CONFIG.provider === 'verified') {
      return VERIFIED.runStep(stepIndex);
    }

    return new Promise(function (resolve, reject) {
      // Timer fallback: no ad provider is configured.
      var remaining = AD_CONFIG.stepSeconds;
      onTick(remaining);
      var iv = setInterval(function () {
        remaining -= 1;
        onTick(Math.max(0, remaining));
        if (remaining <= 0) {
          clearInterval(iv);
          resolve({ verified: false, step: stepIndex });
        }
      }, 1000);
    });
  }

  /* ---------------------------------------------------------------
     VERIFIED-NETWORK SECTION (optional — leave alone unless you switch
     to a network with real server-side postbacks, e.g. AdBlueMedia /
     CPABuild / OGAds). To use: set AD_CONFIG.provider = 'verified' and
     implement the two functions below. This requires the free server
     (Phase 2) to receive the postback and confirm completion.
     --------------------------------------------------------------- */
  const VERIFIED = {
    isReady: function () { return false; },        // return true once wired up
    runStep: function (stepIndex) {
      return Promise.reject(new Error('VERIFIED_NOT_CONFIGURED'));
    },
  };

  return {
    runStep: runStep,
    isConfigured: isConfigured,
    stepSeconds: function () { return AD_CONFIG.stepSeconds; },
    provider: function () { return AD_CONFIG.provider; },
  };
})();
