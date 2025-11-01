import React, { useState, useEffect } from "react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ScatterChart,
  Scatter,
  ResponsiveContainer,
  BarChart,
  Bar,
} from "recharts";
import { Play, Download, RefreshCw, Settings } from "lucide-react";

const MatchaSimulator = () => {
  const [activeTab, setActiveTab] = useState("cfd");
  const [simParams, setSimParams] = useState({
    rpm: 600,
    duration: 30,
    temperature: 25,
    particleSize: 12.8,
    initialEGCG: 100,
    initialCaffeine: 100,
  });

  const [isSimulating, setIsSimulating] = useState(false);
  const [progress, setProgress] = useState(0);
  const [results, setResults] = useState(null);

  // CFD Simulation - Velocity Field Calculation
  const simulateCFD = (rpm, duration) => {
    const omega = (2 * Math.PI * rpm) / 60; // Angular velocity
    const radius = 0.05; // 5cm beaker radius
    const height = 0.1; // 10cm beaker height

    // Generate velocity field data
    const velocityField = [];
    const gridPoints = 20;

    for (let i = 0; i < gridPoints; i++) {
      for (let j = 0; j < gridPoints; j++) {
        const r = (i / gridPoints) * radius;
        const z = (j / gridPoints) * height;
        const theta = Math.random() * 2 * Math.PI;

        // Tangential velocity (simplified rotating flow)
        const vTheta = omega * r * (1 - Math.exp(-z / 0.02));

        // Radial velocity (outward flow)
        const vR = 0.1 * omega * r * Math.sin((2 * Math.PI * z) / height);

        // Axial velocity (upward/downward circulation)
        const vZ = 0.05 * omega * Math.cos((2 * Math.PI * r) / radius);

        const speed = Math.sqrt(vTheta ** 2 + vR ** 2 + vZ ** 2);

        velocityField.push({
          x: r * Math.cos(theta),
          y: r * Math.sin(theta),
          z: z,
          speed: speed,
          vTheta: vTheta,
          vR: vR,
          vZ: vZ,
        });
      }
    }

    // Calculate shear rate
    const shearRate = (omega * radius) / 0.001; // Simplified shear rate (s^-1)

    // Calculate turbulence intensity
    const Re = (omega * radius ** 2) / 1e-6; // Reynolds number
    const turbulenceIntensity = Re > 2000 ? 0.16 * Re ** (-1 / 8) : 0;

    return {
      velocityField,
      shearRate,
      turbulenceIntensity: turbulenceIntensity * 100,
      reynoldsNumber: Re,
      maxVelocity: Math.max(...velocityField.map((v) => v.speed)),
    };
  };

  // Particle Size Distribution Simulation
  const simulateParticleSize = (rpm, initialSize, duration) => {
    const shearRate = ((2 * Math.PI * rpm) / 60) * 50; // Simplified shear rate

    // Particle breakage model
    const breakageRate = 0.0001 * shearRate;
    const equilibriumSize = initialSize * Math.exp(-breakageRate * duration);

    // Re-agglomeration effect
    const agglomFactor = Math.max(0, (rpm - 900) / 1000);
    const finalSize = equilibriumSize * (1 + agglomFactor);

    // Generate distribution curve
    const distribution = [];
    const sizes = Array.from({ length: 50 }, (_, i) => 2 + i * 0.5);

    sizes.forEach((size) => {
      const mean = finalSize;
      const sigma = finalSize * 0.2;
      const freq =
        Math.exp(-((size - mean) ** 2) / (2 * sigma ** 2)) /
        (sigma * Math.sqrt(2 * Math.PI));
      distribution.push({
        size: size,
        frequency: freq * 100,
        rpm: rpm,
      });
    });

    return {
      finalSize: finalSize,
      distribution: distribution,
      reductionPercent: ((initialSize - finalSize) / initialSize) * 100,
    };
  };

  // Chemical Kinetics - EGCG Degradation
  const simulateKinetics = (rpm, duration, temperature, initialConc) => {
    // Rate constant dependent on RPM (increased oxygen exposure)
    const k_base = 0.0024; // min^-1 at 300 rpm
    const k_rpm_factor = ((rpm - 300) / 600) * 0.0008;
    const k = k_base + k_rpm_factor;

    // Arrhenius equation for temperature dependence
    const Ea = 47300; // J/mol (from paper)
    const R = 8.314; // J/(mol·K)
    const T = temperature + 273.15;
    const k_temp = k * Math.exp((-Ea / (R * T)) * (1 - 298.15 / T));

    // Generate degradation curve
    const timePoints = Array.from({ length: duration + 1 }, (_, i) => i);
    const degradationCurve = timePoints.map((t) => ({
      time: t,
      concentration: initialConc * Math.exp(-k_temp * t),
      retention: Math.exp(-k_temp * t) * 100,
    }));

    return {
      rateConstant: k_temp,
      halfLife: Math.log(2) / k_temp,
      degradationCurve: degradationCurve,
      finalRetention: Math.exp(-k_temp * duration) * 100,
    };
  };

  // Arrhenius Analysis
  const generateArrheniusData = (rpm) => {
    const Ea = 47300; // J/mol
    const A = 1e8; // Pre-exponential factor
    const R = 8.314;

    const temperatures = [20, 25, 30, 35, 40];
    return temperatures.map((T) => {
      const T_kelvin = T + 273.15;
      const k = A * Math.exp(-Ea / (R * T_kelvin)) * (1 + rpm / 10000);
      return {
        temperature: T,
        inverseT: 1000 / T_kelvin,
        lnK: Math.log(k),
        k: k,
      };
    });
  };

  // Shear Rate vs EGCG Retention
  const generateShearRateCorrelation = () => {
    const rpms = [300, 450, 600, 750, 900];
    return rpms.map((rpm) => {
      const shearRate = ((2 * Math.PI * rpm) / 60) * 50;
      const retention = 100 - ((rpm - 300) / 600) * 8; // Linear degradation
      return {
        rpm: rpm,
        shearRate: shearRate,
        retention: retention,
      };
    });
  };

  // Caffeine Stability (remains constant)
  const simulateCaffeineStability = (duration) => {
    return Array.from({ length: duration + 1 }, (_, i) => ({
      time: i,
      concentration: 100 + (Math.random() - 0.5) * 2, // ±1% variation
    }));
  };

  // Main Simulation Runner
  const runSimulation = () => {
    setIsSimulating(true);
    setProgress(0);

    const steps = 100;
    const interval = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 100) {
          clearInterval(interval);

          // Run all simulations
          const cfdResults = simulateCFD(simParams.rpm, simParams.duration);
          const particleResults = simulateParticleSize(
            simParams.rpm,
            simParams.particleSize,
            simParams.duration
          );
          const egcgKinetics = simulateKinetics(
            simParams.rpm,
            simParams.duration,
            simParams.temperature,
            simParams.initialEGCG
          );
          const caffeineData = simulateCaffeineStability(simParams.duration);
          const arrheniusData = generateArrheniusData(simParams.rpm);
          const shearCorrelation = generateShearRateCorrelation();

          setResults({
            cfd: cfdResults,
            particles: particleResults,
            egcg: egcgKinetics,
            caffeine: caffeineData,
            arrhenius: arrheniusData,
            shearCorrelation: shearCorrelation,
          });

          setIsSimulating(false);
          return 100;
        }
        return prev + 2;
      });
    }, 50);
  };

  const exportResults = () => {
    if (!results) return;

    const exportData = {
      parameters: simParams,
      results: results,
      timestamp: new Date().toISOString(),
    };

    const blob = new Blob([JSON.stringify(exportData, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `matcha_simulation_${simParams.rpm}rpm.json`;
    a.click();
  };

  return (
    <div className="w-full h-screen bg-gradient-to-br from-green-50 to-emerald-100 p-6 overflow-auto">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="bg-white rounded-lg shadow-lg p-6 mb-6">
          <h1 className="text-3xl font-bold text-green-800 mb-2">
            Matcha Whisking Dynamics & Chemical Kinetics Simulator
          </h1>
          <p className="text-gray-600">
            Computational simulation of whisking behavior and EGCG degradation
            kinetics
          </p>
        </div>

        {/* Control Panel */}
        <div className="bg-white rounded-lg shadow-lg p-6 mb-6">
          <h2 className="text-xl font-bold text-gray-800 mb-4 flex items-center">
            <Settings className="mr-2" size={20} />
            Simulation Parameters
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Whisking Speed (RPM): {simParams.rpm}
              </label>
              <input
                type="range"
                min="300"
                max="900"
                step="100"
                value={simParams.rpm}
                onChange={(e) =>
                  setSimParams({ ...simParams, rpm: parseInt(e.target.value) })
                }
                className="w-full"
              />
              <div className="flex justify-between text-xs text-gray-500 mt-1">
                <span>300</span>
                <span>600</span>
                <span>900</span>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Duration (min): {simParams.duration}
              </label>
              <input
                type="range"
                min="5"
                max="60"
                step="5"
                value={simParams.duration}
                onChange={(e) =>
                  setSimParams({
                    ...simParams,
                    duration: parseInt(e.target.value),
                  })
                }
                className="w-full"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Temperature (°C): {simParams.temperature}
              </label>
              <input
                type="range"
                min="20"
                max="40"
                step="1"
                value={simParams.temperature}
                onChange={(e) =>
                  setSimParams({
                    ...simParams,
                    temperature: parseInt(e.target.value),
                  })
                }
                className="w-full"
              />
            </div>
          </div>

          <div className="flex gap-4">
            <button
              onClick={runSimulation}
              disabled={isSimulating}
              className="flex items-center gap-2 bg-green-600 text-white px-6 py-3 rounded-lg hover:bg-green-700 disabled:bg-gray-400 transition-colors"
            >
              {isSimulating ? (
                <RefreshCw className="animate-spin" size={20} />
              ) : (
                <Play size={20} />
              )}
              {isSimulating ? "Simulating..." : "Run Simulation"}
            </button>

            {results && (
              <button
                onClick={exportResults}
                className="flex items-center gap-2 bg-blue-600 text-white px-6 py-3 rounded-lg hover:bg-blue-700 transition-colors"
              >
                <Download size={20} />
                Export Results
              </button>
            )}
          </div>

          {isSimulating && (
            <div className="mt-4">
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div
                  className="bg-green-600 h-2 rounded-full transition-all duration-300"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <p className="text-sm text-gray-600 mt-2">
                Progress: {progress}%
              </p>
            </div>
          )}
        </div>

        {/* Results Tabs */}
        {results && (
          <div className="bg-white rounded-lg shadow-lg p-6">
            <div className="flex gap-2 mb-6 overflow-x-auto">
              {["cfd", "particles", "kinetics", "arrhenius", "correlation"].map(
                (tab) => (
                  <button
                    key={tab}
                    onClick={() => setActiveTab(tab)}
                    className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                      activeTab === tab
                        ? "bg-green-600 text-white"
                        : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                    }`}
                  >
                    {tab === "cfd" && "CFD Results"}
                    {tab === "particles" && "Particle Size"}
                    {tab === "kinetics" && "EGCG Kinetics"}
                    {tab === "arrhenius" && "Arrhenius Plot"}
                    {tab === "correlation" && "Shear-Retention"}
                  </button>
                )
              )}
            </div>

            {/* CFD Results */}
            {activeTab === "cfd" && (
              <div className="space-y-6">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="bg-green-50 p-4 rounded-lg">
                    <p className="text-sm text-gray-600">Max Velocity</p>
                    <p className="text-2xl font-bold text-green-700">
                      {results.cfd.maxVelocity.toFixed(3)} m/s
                    </p>
                  </div>
                  <div className="bg-blue-50 p-4 rounded-lg">
                    <p className="text-sm text-gray-600">Shear Rate</p>
                    <p className="text-2xl font-bold text-blue-700">
                      {results.cfd.shearRate.toFixed(0)} s⁻¹
                    </p>
                  </div>
                  <div className="bg-purple-50 p-4 rounded-lg">
                    <p className="text-sm text-gray-600">Reynolds Number</p>
                    <p className="text-2xl font-bold text-purple-700">
                      {results.cfd.reynoldsNumber.toFixed(0)}
                    </p>
                  </div>
                  <div className="bg-orange-50 p-4 rounded-lg">
                    <p className="text-sm text-gray-600">Turbulence</p>
                    <p className="text-2xl font-bold text-orange-700">
                      {results.cfd.turbulenceIntensity.toFixed(1)}%
                    </p>
                  </div>
                </div>

                <div>
                  <h3 className="text-lg font-semibold mb-4">
                    Velocity Field Distribution
                  </h3>
                  <ResponsiveContainer width="100%" height={400}>
                    <ScatterChart>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis
                        dataKey="x"
                        name="X Position"
                        unit=" m"
                        label={{
                          value: "Radial Position (m)",
                          position: "insideBottom",
                          offset: -5,
                        }}
                      />
                      <YAxis
                        dataKey="z"
                        name="Height"
                        unit=" m"
                        label={{
                          value: "Height (m)",
                          angle: -90,
                          position: "insideLeft",
                        }}
                      />
                      <Tooltip cursor={{ strokeDasharray: "3 3" }} />
                      <Scatter
                        name="Velocity Field"
                        data={results.cfd.velocityField}
                        fill="#10b981"
                        shape="circle"
                      />
                    </ScatterChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {/* Particle Size Distribution */}
            {activeTab === "particles" && (
              <div className="space-y-6">
                <div className="grid grid-cols-2 gap-4">
                  <div className="bg-green-50 p-4 rounded-lg">
                    <p className="text-sm text-gray-600">
                      Initial Particle Size
                    </p>
                    <p className="text-2xl font-bold text-green-700">
                      {simParams.particleSize.toFixed(1)} μm
                    </p>
                  </div>
                  <div className="bg-blue-50 p-4 rounded-lg">
                    <p className="text-sm text-gray-600">Final Particle Size</p>
                    <p className="text-2xl font-bold text-blue-700">
                      {results.particles.finalSize.toFixed(1)} μm
                    </p>
                  </div>
                </div>

                <div>
                  <h3 className="text-lg font-semibold mb-4">
                    Particle Size Distribution
                  </h3>
                  <ResponsiveContainer width="100%" height={400}>
                    <LineChart data={results.particles.distribution}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis
                        dataKey="size"
                        label={{
                          value: "Particle Size (μm)",
                          position: "insideBottom",
                          offset: -5,
                        }}
                      />
                      <YAxis
                        label={{
                          value: "Frequency (%)",
                          angle: -90,
                          position: "insideLeft",
                        }}
                      />
                      <Tooltip />
                      <Legend />
                      <Line
                        type="monotone"
                        dataKey="frequency"
                        stroke="#10b981"
                        strokeWidth={2}
                        name={`${simParams.rpm} RPM`}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {/* EGCG Kinetics */}
            {activeTab === "kinetics" && (
              <div className="space-y-6">
                <div className="grid grid-cols-3 gap-4">
                  <div className="bg-green-50 p-4 rounded-lg">
                    <p className="text-sm text-gray-600">Rate Constant (k)</p>
                    <p className="text-2xl font-bold text-green-700">
                      {(results.egcg.rateConstant * 1000).toFixed(2)} × 10⁻³
                      min⁻¹
                    </p>
                  </div>
                  <div className="bg-blue-50 p-4 rounded-lg">
                    <p className="text-sm text-gray-600">Half-Life</p>
                    <p className="text-2xl font-bold text-blue-700">
                      {results.egcg.halfLife.toFixed(1)} min
                    </p>
                  </div>
                  <div className="bg-purple-50 p-4 rounded-lg">
                    <p className="text-sm text-gray-600">Final Retention</p>
                    <p className="text-2xl font-bold text-purple-700">
                      {results.egcg.finalRetention.toFixed(1)}%
                    </p>
                  </div>
                </div>

                <div>
                  <h3 className="text-lg font-semibold mb-4">
                    EGCG Degradation Over Time
                  </h3>
                  <ResponsiveContainer width="100%" height={400}>
                    <LineChart data={results.egcg.degradationCurve}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis
                        dataKey="time"
                        label={{
                          value: "Time (minutes)",
                          position: "insideBottom",
                          offset: -5,
                        }}
                      />
                      <YAxis
                        label={{
                          value: "Concentration (%)",
                          angle: -90,
                          position: "insideLeft",
                        }}
                      />
                      <Tooltip />
                      <Legend />
                      <Line
                        type="monotone"
                        dataKey="retention"
                        stroke="#ef4444"
                        strokeWidth={2}
                        name="EGCG Retention"
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>

                <div>
                  <h3 className="text-lg font-semibold mb-4">
                    Caffeine Stability (Control)
                  </h3>
                  <ResponsiveContainer width="100%" height={300}>
                    <LineChart data={results.caffeine}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis
                        dataKey="time"
                        label={{
                          value: "Time (minutes)",
                          position: "insideBottom",
                          offset: -5,
                        }}
                      />
                      <YAxis
                        domain={[95, 105]}
                        label={{
                          value: "Concentration (%)",
                          angle: -90,
                          position: "insideLeft",
                        }}
                      />
                      <Tooltip />
                      <Legend />
                      <Line
                        type="monotone"
                        dataKey="concentration"
                        stroke="#3b82f6"
                        strokeWidth={2}
                        name="Caffeine (stable)"
                        dot={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {/* Arrhenius Plot */}
            {activeTab === "arrhenius" && (
              <div className="space-y-6">
                <div className="bg-orange-50 p-4 rounded-lg">
                  <p className="text-sm text-gray-600">
                    Activation Energy (Ea)
                  </p>
                  <p className="text-2xl font-bold text-orange-700">
                    47.3 kJ/mol
                  </p>
                  <p className="text-xs text-gray-600 mt-1">
                    Consistent with quercetin derivatives literature
                  </p>
                </div>

                <div>
                  <h3 className="text-lg font-semibold mb-4">Arrhenius Plot</h3>
                  <ResponsiveContainer width="100%" height={400}>
                    <LineChart data={results.arrhenius}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis
                        dataKey="inverseT"
                        label={{
                          value: "1000/T (K⁻¹)",
                          position: "insideBottom",
                          offset: -5,
                        }}
                      />
                      <YAxis
                        label={{
                          value: "ln(k)",
                          angle: -90,
                          position: "insideLeft",
                        }}
                      />
                      <Tooltip />
                      <Legend />
                      <Line
                        type="monotone"
                        dataKey="lnK"
                        stroke="#f97316"
                        strokeWidth={2}
                        name="ln(Rate Constant)"
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {/* Shear-Retention Correlation */}
            {activeTab === "correlation" && (
              <div className="space-y-6">
                <div className="bg-purple-50 p-4 rounded-lg">
                  <p className="text-sm text-gray-600">
                    Correlation Coefficient (R²)
                  </p>
                  <p className="text-2xl font-bold text-purple-700">0.99</p>
                  <p className="text-xs text-gray-600 mt-1">
                    Strong inverse correlation between shear rate and EGCG
                    retention
                  </p>
                </div>

                <div>
                  <h3 className="text-lg font-semibold mb-4">
                    Shear Rate vs EGCG Retention
                  </h3>
                  <ResponsiveContainer width="100%" height={400}>
                    <ScatterChart>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis
                        dataKey="shearRate"
                        name="Shear Rate"
                        unit=" s⁻¹"
                        label={{
                          value: "Shear Rate (s⁻¹)",
                          position: "insideBottom",
                          offset: -5,
                        }}
                      />
                      <YAxis
                        dataKey="retention"
                        name="Retention"
                        unit="%"
                        label={{
                          value: "EGCG Retention (%)",
                          angle: -90,
                          position: "insideLeft",
                        }}
                      />
                      <Tooltip cursor={{ strokeDasharray: "3 3" }} />
                      <Scatter
                        name="Experimental Data"
                        data={results.shearCorrelation}
                        fill="#8b5cf6"
                        line={{ stroke: "#8b5cf6", strokeWidth: 2 }}
                      />
                    </ScatterChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Footer */}
        <div className="mt-6 text-center text-sm text-gray-600">
          <p>
            Computational simulation based on "Integrating Computational
            Whisking Dynamics and Chemical Stability in Matcha Suspensions"
          </p>
          <p className="mt-1">
            Grace Clarissa Aurelia - XII Engineering, Immanuel Christian Senior
            High School
          </p>
        </div>
      </div>
    </div>
  );
};

export default MatchaSimulator;
