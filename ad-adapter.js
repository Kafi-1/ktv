/* =====================================================================
   AD ADAPTER  (ad-adapter.js)
   ---------------------------------------------------------------------
   One place that controls how a single "rewarded ad step" behaves.
   unlock.js calls AdAdapter.runStep(...) for each step and waits for it
   to finish before unlocking the next step.

   >>> WHERE TO PUT YOUR ADSTERRA CODE <<<
   Edit the AD_CONFIG block just below.
     - provider: 'adsterra'  -> opens your Adsterra Direct Link + runs timer
     - provider: 'timer'     -> no ad, just the countdown (fallback)
     - adsterraDirectLink    -> paste your Adsterra "Direct Link" URL here
     - stepSeconds           -> how long each step waits (default 25s)

   NOTE (honest): Adsterra does NOT send a verified "ad completed" signal
   back to a server, so a step is considered done after the timer ends.
   This deters casual users but is not cryptographically cheat-proof.
   To get real verified completion, use a network that supports S2S
   postbacks and wire it in the VERIFIED-NETWORK section at the bottom.
   ===================================================================== */

const AdAdapter = (function () {
  // ============ EDIT THIS CONFIG ============
  const AD_CONFIG = {
    provider: 'adsterra',      // 'adsterra' | 'timer' | 'verified'
    usePopunder: false,        // Direct Link mode. A popunder can only fire ONCE per visit, so it
                               // cannot cover every step — Direct Link opens a real ad tab on each step.
    adsterraDirectLink: 'https://www.profitableratecpmnetwork.com/x8cdei1r?key=f0b285162e5c28f7f51abe1875954458',    // Adsterra Smart/Direct Link — opens a real ad tab on each step
                               //       example: 'https://www.effectiveratecpm.com/abcd1234'
    stepSeconds: 25,           // countdown seconds per step
    openAdEveryStep: true,     // open the ad link on each step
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
      // Adsterra step handling.
      if (AD_CONFIG.provider === 'adsterra') {
        if (AD_CONFIG.usePopunder) {
          // The popunder script (placed in unlock.html) opens the ad automatically
          // on this button click. Nothing to open here — just run the timer.
          onAdOpened();
        } else if (AD_CONFIG.adsterraDirectLink) {
          if (AD_CONFIG.openAdEveryStep) {
            try {
              window.open(AD_CONFIG.adsterraDirectLink, '_blank', 'noopener');
              onAdOpened();
            } catch (e) { /* popup blocked — timer still runs */ }
          }
        } else {
          reject(new Error('AD_UNAVAILABLE'));
          return;
        }
      }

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
