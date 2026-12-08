import type { ModelId } from '../core/types';

// Scientific Constants:
// - FX-991ES PLUS 2nd edition: 40 CODATA 2014 constants (SHIFT 7, codes 01–40)
// - FX-991CW (ClassWiz): 47 CODATA 2018 constants (CATALOG -> Sci Constants, codes 01–47)
export interface ScientificConstant {
  code: string;
  symbol: string;
  name: string;
  value: number;
  unit: string;
  category: 'Universal' | 'Electromagnetic' | 'Atomic & Nuclear' | 'Physico-Chemical' | 'Adopted' | 'Other';
}

export const SCIENTIFIC_CONSTANTS_991ES: ScientificConstant[] = [
  { code: '01', symbol: 'mp', name: 'Proton mass', value: 1.672621898e-27, unit: 'kg', category: 'Atomic & Nuclear' },
  { code: '02', symbol: 'mn', name: 'Neutron mass', value: 1.674927471e-27, unit: 'kg', category: 'Atomic & Nuclear' },
  { code: '03', symbol: 'me', name: 'Electron mass', value: 9.10938356e-31, unit: 'kg', category: 'Atomic & Nuclear' },
  { code: '04', symbol: 'mμ', name: 'Muon mass', value: 1.883531594e-28, unit: 'kg', category: 'Atomic & Nuclear' },
  { code: '05', symbol: 'a0', name: 'Bohr radius', value: 5.2917721067e-11, unit: 'm', category: 'Atomic & Nuclear' },
  { code: '06', symbol: 'h', name: 'Planck constant', value: 6.62607004e-34, unit: 'J·s', category: 'Universal' },
  { code: '07', symbol: 'μN', name: 'Nuclear magneton', value: 5.050783699e-27, unit: 'J/T', category: 'Electromagnetic' },
  { code: '08', symbol: 'μB', name: 'Bohr magneton', value: 9.274009994e-24, unit: 'J/T', category: 'Electromagnetic' },
  { code: '09', symbol: 'ħ', name: 'Reduced Planck', value: 1.0545718e-34, unit: 'J·s', category: 'Universal' },
  { code: '10', symbol: 'α', name: 'Fine-structure', value: 7.2973525664e-3, unit: '', category: 'Atomic & Nuclear' },
  { code: '11', symbol: 're', name: 'Classical e⁻ radius', value: 2.8179403227e-15, unit: 'm', category: 'Atomic & Nuclear' },
  { code: '12', symbol: 'λc', name: 'Compton wavelength', value: 2.4263102367e-12, unit: 'm', category: 'Atomic & Nuclear' },
  { code: '13', symbol: 'γp', name: 'Proton gyromag.', value: 2.6752219e8, unit: 's⁻¹T⁻¹', category: 'Atomic & Nuclear' },
  { code: '14', symbol: 'λcp', name: 'Proton Compton λ', value: 1.32140985396e-15, unit: 'm', category: 'Atomic & Nuclear' },
  { code: '15', symbol: 'λcn', name: 'Neutron Compton λ', value: 1.31959090481e-15, unit: 'm', category: 'Atomic & Nuclear' },
  { code: '16', symbol: 'R∞', name: 'Rydberg constant', value: 10973731.568508, unit: 'm⁻¹', category: 'Atomic & Nuclear' },
  { code: '17', symbol: 'u', name: 'Atomic mass const.', value: 1.66053904e-27, unit: 'kg', category: 'Physico-Chemical' },
  { code: '18', symbol: 'μp', name: 'Proton mag. mom.', value: 1.4106067873e-26, unit: 'J/T', category: 'Atomic & Nuclear' },
  { code: '19', symbol: 'μe', name: 'Electron mag. mom.', value: -9.28476462e-24, unit: 'J/T', category: 'Atomic & Nuclear' },
  { code: '20', symbol: 'μn', name: 'Neutron mag. mom.', value: -9.662365e-27, unit: 'J/T', category: 'Atomic & Nuclear' },
  { code: '21', symbol: 'μμ', name: 'Muon mag. mom.', value: -4.49044826e-26, unit: 'J/T', category: 'Atomic & Nuclear' },
  { code: '22', symbol: 'F', name: 'Faraday constant', value: 96485.33289, unit: 'C/mol', category: 'Physico-Chemical' },
  { code: '23', symbol: 'e', name: 'Elementary charge', value: 1.6021766208e-19, unit: 'C', category: 'Electromagnetic' },
  { code: '24', symbol: 'NA', name: 'Avogadro constant', value: 6.022140857e23, unit: 'mol⁻¹', category: 'Physico-Chemical' },
  { code: '25', symbol: 'k', name: 'Boltzmann constant', value: 1.38064852e-23, unit: 'J/K', category: 'Physico-Chemical' },
  { code: '26', symbol: 'Vm', name: 'Molar vol. ideal gas', value: 2.2710947e-2, unit: 'm³/mol', category: 'Physico-Chemical' },
  { code: '27', symbol: 'R', name: 'Molar gas constant', value: 8.3144598, unit: 'J/(mol·K)', category: 'Physico-Chemical' },
  { code: '28', symbol: 'c0', name: 'Speed of light', value: 299792458, unit: 'm/s', category: 'Universal' },
  { code: '29', symbol: 'c1', name: 'First radiation', value: 3.74177179e-16, unit: 'W·m²', category: 'Physico-Chemical' },
  { code: '30', symbol: 'c2', name: 'Second radiation', value: 1.43877736e-2, unit: 'm·K', category: 'Physico-Chemical' },
  { code: '31', symbol: 'σ', name: 'Stefan-Boltzmann', value: 5.670367e-8, unit: 'W/(m²K⁴)', category: 'Physico-Chemical' },
  { code: '32', symbol: 'ε0', name: 'Electric constant', value: 8.854187817e-12, unit: 'F/m', category: 'Universal' },
  { code: '33', symbol: 'μ0', name: 'Magnetic constant', value: 1.2566370614e-6, unit: 'N/A²', category: 'Universal' },
  { code: '34', symbol: 'Φ0', name: 'Magnetic flux quantum', value: 2.067833831e-15, unit: 'Wb', category: 'Electromagnetic' },
  { code: '35', symbol: 'g', name: 'Standard gravity', value: 9.80665, unit: 'm/s²', category: 'Adopted' },
  { code: '36', symbol: 'G0', name: 'Conductance quantum', value: 7.748091731e-5, unit: 'S', category: 'Electromagnetic' },
  { code: '37', symbol: 'Z0', name: 'Vacuum impedance', value: 376.730313461, unit: 'Ω', category: 'Universal' },
  { code: '38', symbol: 't', name: 'Celsius temp offset', value: 273.15, unit: 'K', category: 'Other' },
  { code: '39', symbol: 'G', name: 'Newtonian gravity', value: 6.67408e-11, unit: 'm³/(kg·s²)', category: 'Universal' },
  { code: '40', symbol: 'atm', name: 'Standard atmosphere', value: 101325, unit: 'Pa', category: 'Adopted' },
];

export const SCIENTIFIC_CONSTANTS_991CW: ScientificConstant[] = [
  { code: '01', symbol: 'mp', name: 'Proton mass', value: 1.67262192369e-27, unit: 'kg', category: 'Atomic & Nuclear' },
  { code: '02', symbol: 'mn', name: 'Neutron mass', value: 1.67492749804e-27, unit: 'kg', category: 'Atomic & Nuclear' },
  { code: '03', symbol: 'me', name: 'Electron mass', value: 9.1093837015e-31, unit: 'kg', category: 'Atomic & Nuclear' },
  { code: '04', symbol: 'mμ', name: 'Muon mass', value: 1.883531627e-28, unit: 'kg', category: 'Atomic & Nuclear' },
  { code: '05', symbol: 'a0', name: 'Bohr radius', value: 5.29177210903e-11, unit: 'm', category: 'Atomic & Nuclear' },
  { code: '06', symbol: 'h', name: 'Planck constant', value: 6.62607015e-34, unit: 'J·s', category: 'Universal' },
  { code: '07', symbol: 'μN', name: 'Nuclear magneton', value: 5.0507837461e-27, unit: 'J/T', category: 'Electromagnetic' },
  { code: '08', symbol: 'μB', name: 'Bohr magneton', value: 9.2740100783e-24, unit: 'J/T', category: 'Electromagnetic' },
  { code: '09', symbol: 'ħ', name: 'Reduced Planck', value: 1.054571817e-34, unit: 'J·s', category: 'Universal' },
  { code: '10', symbol: 'α', name: 'Fine-structure', value: 7.2973525693e-3, unit: '', category: 'Atomic & Nuclear' },
  { code: '11', symbol: 're', name: 'Classical e⁻ radius', value: 2.8179403262e-15, unit: 'm', category: 'Atomic & Nuclear' },
  { code: '12', symbol: 'λc', name: 'Compton wavelength', value: 2.42631023867e-12, unit: 'm', category: 'Atomic & Nuclear' },
  { code: '13', symbol: 'γp', name: 'Proton gyromag.', value: 2.6752218744e8, unit: 's⁻¹T⁻¹', category: 'Atomic & Nuclear' },
  { code: '14', symbol: 'λcp', name: 'Proton Compton λ', value: 1.32140985539e-15, unit: 'm', category: 'Atomic & Nuclear' },
  { code: '15', symbol: 'λcn', name: 'Neutron Compton λ', value: 1.31959090581e-15, unit: 'm', category: 'Atomic & Nuclear' },
  { code: '16', symbol: 'R∞', name: 'Rydberg constant', value: 10973731.56816, unit: 'm⁻¹', category: 'Atomic & Nuclear' },
  { code: '17', symbol: 'u', name: 'Atomic mass const.', value: 1.6605390666e-27, unit: 'kg', category: 'Physico-Chemical' },
  { code: '18', symbol: 'μp', name: 'Proton mag. mom.', value: 1.41060679736e-26, unit: 'J/T', category: 'Atomic & Nuclear' },
  { code: '19', symbol: 'μe', name: 'Electron mag. mom.', value: -9.2847647043e-24, unit: 'J/T', category: 'Atomic & Nuclear' },
  { code: '20', symbol: 'μn', name: 'Neutron mag. mom.', value: -9.6623651e-27, unit: 'J/T', category: 'Atomic & Nuclear' },
  { code: '21', symbol: 'μμ', name: 'Muon mag. mom.', value: -4.4904483e-26, unit: 'J/T', category: 'Atomic & Nuclear' },
  { code: '22', symbol: 'F', name: 'Faraday constant', value: 96485.33212, unit: 'C/mol', category: 'Physico-Chemical' },
  { code: '23', symbol: 'e', name: 'Elementary charge', value: 1.602176634e-19, unit: 'C', category: 'Electromagnetic' },
  { code: '24', symbol: 'NA', name: 'Avogadro constant', value: 6.02214076e23, unit: 'mol⁻¹', category: 'Physico-Chemical' },
  { code: '25', symbol: 'k', name: 'Boltzmann constant', value: 1.380649e-23, unit: 'J/K', category: 'Physico-Chemical' },
  { code: '26', symbol: 'Vm', name: 'Molar vol. ideal gas', value: 2.271095464e-2, unit: 'm³/mol', category: 'Physico-Chemical' },
  { code: '27', symbol: 'R', name: 'Molar gas constant', value: 8.314462618, unit: 'J/(mol·K)', category: 'Physico-Chemical' },
  { code: '28', symbol: 'c0', name: 'Speed of light', value: 299792458, unit: 'm/s', category: 'Universal' },
  { code: '29', symbol: 'c1', name: 'First radiation', value: 3.741771852e-16, unit: 'W·m²', category: 'Physico-Chemical' },
  { code: '30', symbol: 'c2', name: 'Second radiation', value: 1.438776877e-2, unit: 'm·K', category: 'Physico-Chemical' },
  { code: '31', symbol: 'σ', name: 'Stefan-Boltzmann', value: 5.670374419e-8, unit: 'W/(m²K⁴)', category: 'Physico-Chemical' },
  { code: '32', symbol: 'ε0', name: 'Electric constant', value: 8.8541878128e-12, unit: 'F/m', category: 'Universal' },
  { code: '33', symbol: 'μ0', name: 'Magnetic constant', value: 1.25663706212e-6, unit: 'N/A²', category: 'Universal' },
  { code: '34', symbol: 'Φ0', name: 'Magnetic flux quantum', value: 2.067833848e-15, unit: 'Wb', category: 'Electromagnetic' },
  { code: '35', symbol: 'g', name: 'Standard gravity', value: 9.80665, unit: 'm/s²', category: 'Adopted' },
  { code: '36', symbol: 'G0', name: 'Conductance quantum', value: 7.748091729e-5, unit: 'S', category: 'Electromagnetic' },
  { code: '37', symbol: 'Z0', name: 'Vacuum impedance', value: 376.730313668, unit: 'Ω', category: 'Universal' },
  { code: '38', symbol: 't', name: 'Celsius temp offset', value: 273.15, unit: 'K', category: 'Other' },
  { code: '39', symbol: 'G', name: 'Newtonian gravity', value: 6.6743e-11, unit: 'm³/(kg·s²)', category: 'Universal' },
  { code: '40', symbol: 'atm', name: 'Standard atmosphere', value: 101325, unit: 'Pa', category: 'Adopted' },
  // 7 additional CODATA 2018 constants included on FX-991CW (total 47)
  { code: '41', symbol: 'lP', name: 'Planck length', value: 1.616255e-35, unit: 'm', category: 'Universal' },
  { code: '42', symbol: 'tP', name: 'Planck time', value: 5.391247e-44, unit: 's', category: 'Universal' },
  { code: '43', symbol: 'KJ', name: 'Josephson constant', value: 4.835978484e14, unit: 'Hz/V', category: 'Electromagnetic' },
  { code: '44', symbol: 'RK', name: 'von Klitzing constant', value: 25812.80745, unit: 'Ω', category: 'Electromagnetic' },
  { code: '45', symbol: 'mτ', name: 'Tau mass', value: 3.16754e-27, unit: 'kg', category: 'Atomic & Nuclear' },
  { code: '46', symbol: 'RK-90', name: 'Conv. von Klitzing', value: 25812.807, unit: 'Ω', category: 'Adopted' },
  { code: '47', symbol: 'KJ-90', name: 'Conv. Josephson', value: 4.835979e14, unit: 'Hz/V', category: 'Adopted' },
];

export function getScientificConstants(model: ModelId): ScientificConstant[] {
  return model === '991cw' ? SCIENTIFIC_CONSTANTS_991CW : SCIENTIFIC_CONSTANTS_991ES;
}

// Default export retains all 47 CODATA 2018 constants for backward compatibility
export const SCIENTIFIC_CONSTANTS: ScientificConstant[] = SCIENTIFIC_CONSTANTS_991CW;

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
  { code: '27', label: 'mmHg▸Pa', factor: 133.322387415 },
  { code: '28', label: 'Pa▸mmHg', factor: 1 / 133.322387415 },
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
