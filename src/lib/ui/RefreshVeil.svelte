<div class="veil" aria-hidden="true"></div>

<style>
  .veil {
    position: absolute;
    inset: var(--refresh-veil-inset, -4px);
    z-index: 2;
    background: linear-gradient(
      100deg,
      rgb(243 238 228 / 0.55) 30%,
      rgb(255 255 255 / 0.75) 50%,
      rgb(243 238 228 / 0.55) 70%
    );
    background-size: 300% 100%;
    animation:
      veil-in var(--duration-base) var(--ease-out) both,
      veil-shine 1.4s linear infinite;
  }
  @keyframes veil-in {
    from {
      opacity: 0;
    }
  }
  @keyframes veil-shine {
    from {
      background-position: 100% 0;
    }
    to {
      background-position: 0 0;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .veil {
      animation: none;
    }
  }
</style>
