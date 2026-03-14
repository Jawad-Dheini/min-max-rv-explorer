# Distributions of the Minimum and Maximum

This is a small interactive visualization I built to better understand how the distributions of the minimum and maximum change when sampling independent random variables.

The tool lets the user:
- choose a base distribution
- vary the sample size
- compare the theoretical CDFs with simulation
- inspect the threshold-based probability reasoning
- compare the resulting PMF/PDF shapes
- view one actual sample together with its minimum and maximum

## Why I made this

I built this while reviewing course material on the minimum and maximum of independent random variables. The goal was to make the formulas more intuitive by connecting them to simulation and graphs.

## Features

- Fair die, Uniform(0,1), and Exponential(1) base distributions
- Adjustable sample size
- Adjustable number of Monte Carlo trials
- Exact CDF formulas for the minimum and maximum
- Simulation-based empirical comparison
- PMF/density comparison
- Threshold view showing the probability conditions behind the formulas

## Main formulas

If \(X_1, \dots, X_n\) are independent with CDF \(F_X\), then

- \(F_{\max}(x) = [F_X(x)]^n\)
- \(F_{\min}(x) = 1 - [1 - F_X(x)]^n\)

For continuous distributions,

- \(f_{\max}(x) = n[F_X(x)]^{n-1}f_X(x)\)
- \(f_{\min}(x) = n[1-F_X(x)]^{n-1}f_X(x)\)

## Running locally
This project uses npm for dependency management. All required packages are listed in `package.json`.

Make sure Node.js and npm are installed, then run:

```bash
npm install
npm run dev
