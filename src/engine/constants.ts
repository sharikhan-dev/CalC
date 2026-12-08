// 40 Scientific Constants (SHIFT 7 on 991ES / Catalog on 991CW)
export interface ScientificConstant {
  code: string;
  symbol: string;
  name: string;
  value: number;
  unit: string;
}

export const SCIENTIFIC_CONSTANTS: ScientificConstant[] = [
  { code: '01', symbol: 'mp', name: 'Proton mass', value: 1.67262192369e-27, unit: 'kg' },
  { code: '02', symbol: 'mn', name: 'Neutron mass', value: 1.67492749804e-27, unit: 'kg' },
  { code: '03', symbol: 'me', name: 'Electron mass', value: 9.1093837015e-31, unit: 'kg' },
  { code: '04', symbol: 'mμ', name: 'Muon mass', value: 1.883531627e-28, unit: 'kg' },
  { code: '05', symbol: 'a0', name: 'Bohr radius', value: 5.29177210903e-11, unit: 'm' },
  { code: '06', symbol: 'h', name: 'Planck constant', value: 6.62607015e-34, unit: 'J·s' },
  { code: '07', symbol: 'μN', name: 'Nuclear magneton', value: 5.0507837461e-27, unit: 'J/T' },
  { code: '08', symbol: 'μB', name: 'Bohr magneton', value: 9.2740100783e-24, unit: 'J/T' },
  { code: '09', symbol: 'ħ', name: 'Reduced Planck', value: 1.054571817e-34, unit: 'J·s' },
  { code: '10', symbol: 'α', name: 'Fine-structure const', value: 7.2973525693e-3, unit: '' },
  { code: '11', symbol: 're', name: 'Classical electron rad', value: 2.8179403262e-15, unit: 'm' },
  { code: '12', symbol: 'λc', name: 'Compton wavelength', value: 2.42631023867e-12, unit: 'm' },
  { code: '13', symbol: 'γp', name: 'Proton gyromagnetic', value: 2.6752218744e8, unit: 's⁻¹T⁻¹' },
  { code: '14', symbol: 'λcp', name: 'Proton Compton λ', value: 1.32140985539e-15, unit: 'm' },
  { code: '15', symbol: 'λcn', name: 'Neutron Compton λ', value: 1.31959090581e-15, unit: 'm' },
  { code: '16', symbol: 'R∞', name: 'Rydberg constant', value: 1.097373156816e7, unit: 'm⁻¹' },
  { code: '17', symbol: 'u', name: 'Atomic mass constant', value: 1.6605390666e-27, unit: 'kg' },
  { code: '18', symbol: 'μp', name: 'Proton magnetic mom', value: 1.41060679736e-26, unit: 'J/T' },
  { code: '19', symbol: 'μe', name: 'Electron mag moment', value: -9.2847647043e-24, unit: 'J/T' },
  { code: '20', symbol: 'μn', name: 'Neutron mag moment', value: -9.6623651e-27, unit: 'J/T' },
  { code: '21', symbol: 'μμ', name: 'Muon magnetic mom', value: -4.4904483e-26, unit: 'J/T' },
  { code: '22', symbol: 'F', name: 'Faraday constant', value: 96485.33212, unit: 'C/mol' },
  { code: '23', symbol: 'e', name: 'Elementary charge', value: 1.602176634e-19, unit: 'C' },
  { code: '24', symbol: 'NA', name: 'Avogadro constant', value: 6.02214076e23, unit: 'mol⁻¹' },
  { code: '25', symbol: 'k', name: 'Boltzmann constant', value: 1.380649e-23, unit: 'J/K' },
  { code: '26', symbol: 'Vm', name: 'Molar volume ideal gas', value: 2.271095464e-2, unit: 'm³/mol' },
  { code: '27', symbol: 'R', name: 'Molar gas constant', value: 8.314462618, unit: 'J/(mol·K)' },
  { code: '28', symbol: 'c0', name: 'Speed of light', value: 299792458, unit: 'm/s' },
  { code: '29', symbol: 'C1', name: 'First radiation const', value: 3.741771852e-16, unit: 'W·m²' },
  { code: '30', symbol: 'C2', name: 'Second radiation const', value: 1.438776877e-2, unit: 'm·K' },
  { code: '31', symbol: 'σ', name: 'Stefan-Boltzmann', value: 5.670374419e-8, unit: 'W/(m²K⁴)' },
  { code: '32', symbol: 'ε0', name: 'Electric constant', value: 8.8541878128e-12, unit: 'F/m' },
  { code: '33', symbol: 'μ0', name: 'Magnetic constant', value: 1.25663706212e-6, unit: 'N/A²' },
  { code: '34', symbol: 'Φ0', name: 'Magnetic flux quantum', value: 2.067833848e-15, unit: 'Wb' },
  { code: '35', symbol: 'g', name: 'Standard gravity', value: 9.80665, unit: 'm/s²' },
  { code: '36', symbol: 'G0', name: 'Conductance quantum', value: 7.748091729e-5, unit: 'S' },
  { code: '37', symbol: 'Z0', name: 'Vacuum impedance', value: 376.730313668, unit: 'Ω' },
  { code: '38', symbol: 't', name: 'Celsius temp offset', value: 273.15, unit: 'K' },
  { code: '39', symbol: 'G', name: 'Newtonian gravity', value: 6.6743e-11, unit: 'm³/(kg·s²)' },
  { code: '40', symbol: 'atm', name: 'Standard atmosphere', value: 101325, unit: 'Pa' },
];

// 40 Unit Conversions (SHIFT 8 on 991ES / Catalog on 991CW)
export interface UnitConversion {
  code: string;
  label: string;
  factor?: number; // multiply by factor
  fn?: (x: number) => number;
}

export const UNIT_CONVERSIONS: UnitConversion[] = [
  { code: '01', label: 'in▸cm', factor: 2.54 },
  { code: '02', label: 'cm▸in', factor: 1 / 2.54 },
  { code: '03', label: 'ft▸m', factor: 0.3048 },
  { code: '04', label: 'm▸ft', factor: 1 / 0.3048 },
  { code: '05', label: 'yd▸m', factor: 0.9144 },
  { code: '06', label: 'm▸yd', factor: 1 / 0.9144 },
  { code: '07', label: 'mile▸km', factor: 1.609344 },
  { code: '08', label: 'km▸mile', factor: 1 / 1.609344 },
  { code: '09', label: 'n mile▸m', factor: 1852 },
  { code: '10', label: 'm▸n mile', factor: 1 / 1852 },
  { code: '11', label: 'acre▸m²', factor: 4046.8564224 },
  { code: '12', label: 'm²▸acre', factor: 1 / 4046.8564224 },
  { code: '13', label: 'gal(US)▸L', factor: 3.785411784 },
  { code: '14', label: 'L▸gal(US)', factor: 1 / 3.785411784 },
  { code: '15', label: 'gal(UK)▸L', factor: 4.54609 },
  { code: '16', label: 'L▸gal(UK)', factor: 1 / 4.54609 },
  { code: '17', label: 'pc▸km', factor: 3.08567758149e13 },
  { code: '18', label: 'km▸pc', factor: 1 / 3.08567758149e13 },
  { code: '19', label: 'km/h▸m/s', factor: 1 / 3.6 },
  { code: '20', label: 'm/s▸km/h', factor: 3.6 },
  { code: '21', label: 'oz▸g', factor: 28.349523125 },
  { code: '22', label: 'g▸oz', factor: 1 / 28.349523125 },
  { code: '23', label: 'lb▸kg', factor: 0.45359237 },
  { code: '24', label: 'kg▸lb', factor: 1 / 0.45359237 },
  { code: '25', label: 'atm▸Pa', factor: 101325 },
  { code: '26', label: 'Pa▸atm', factor: 1 / 101325 },
  { code: '27', label: 'mmHg▸Pa', factor: 133.3223684 },
  { code: '28', label: 'Pa▸mmHg', factor: 1 / 133.3223684 },
  { code: '29', label: 'hp▸kW', factor: 0.74569987158 },
  { code: '30', label: 'kW▸hp', factor: 1 / 0.74569987158 },
  { code: '31', label: 'kgf/cm²▸Pa', factor: 98066.5 },
  { code: '32', label: 'Pa▸kgf/cm²', factor: 1 / 98066.5 },
  { code: '33', label: 'kgf·m▸J', factor: 9.80665 },
  { code: '34', label: 'J▸kgf·m', factor: 1 / 9.80665 },
  { code: '35', label: 'lbf/in²▸kPa', factor: 6.894757293 },
  { code: '36', label: 'kPa▸lbf/in²', factor: 1 / 6.894757293 },
  { code: '37', label: '°F▸°C', fn: (x) => ((x - 32) * 5) / 9 },
  { code: '38', label: '°C▸°F', fn: (x) => (x * 9) / 5 + 32 },
  { code: '39', label: 'J▸cal', factor: 1 / 4.1868 },
  { code: '40', label: 'cal▸J', factor: 4.1868 },
];

export const ENG_SYMBOLS: Record<number, string> = {
  18: 'E',
  15: 'P',
  12: 'T',
  9: 'G',
  6: 'M',
  3: 'k',
  0: '',
  [-3]: 'm',
  [-6]: 'μ',
  [-9]: 'n',
  [-12]: 'p',
  [-15]: 'f',
};
