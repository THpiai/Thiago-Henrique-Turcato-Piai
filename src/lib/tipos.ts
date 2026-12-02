import type { TalhaoGeo } from './geo'

/** Campo local: 1 enquanto o registro ainda não subiu para o servidor. */
type Local = { _pendente?: 0 | 1; _auto?: 0 | 1 }
/** Preenchido quando o registro foi para a lixeira. */
type Apagavel = { excluido_em?: string | null }

export type Perfil = 'dono' | 'encarregado' | 'operador'
export type Pessoa = { id: string; nome: string; email: string; perfil: Perfil; ativo: boolean }

export type Talhao = TalhaoGeo & Local & {
  nome: string; area_ha: number; pluviometro: boolean; ativo: boolean; observacao?: string | null
}
export type Insumo = Local & Apagavel & {
  id: string; nome: string; tipo: string; unidade: string; estoque_minimo?: number | null; ativo: boolean
  fabricante?: string | null; ingrediente_ativo?: string | null; classe?: string | null
  dose_ha_padrao?: number | null; preco_unitario?: number | null
}
export type Ciclo = Local & Apagavel & {
  id: string; talhao_id: string; safra: string; cultura: string; cultivar?: string | null
  ciclo_cultivar_dias?: number | null; data_plantio?: string | null; populacao_plantas_ha?: number | null
  estadio_atual?: string | null; data_estadio?: string | null; colheita_prevista?: string | null
  data_colheita?: string | null; producao?: number | null; unidade_producao?: 'sc' | 't' | null
  meta_por_ha?: number | null; corte_cana?: number | null; atr_kg_t?: number | null
  status: 'Planejado' | 'Em andamento' | 'Colhido'; observacao?: string | null
  /** Área plantada nesta safra, quando diferente da área do talhão (safras passadas). */
  area_ha?: number | null
  /** Custo de insumos por ha informado à mão (safras passadas, sem as aplicações no app). */
  custo_insumos_ha?: number | null
}
export type Operacao = Local & Apagavel & {
  id: string; data_hora: string; autor_id: string; talhao_id: string; ciclo_id?: string | null; tipo: string
  area_ha?: number | null; horas?: number | null; alvo?: string | null; volume_calda_l_ha?: number | null
  temperatura_c?: number | null; umidade_pct?: number | null; vento_kmh?: number | null
  receituario?: string | null; latitude?: number | null; longitude?: number | null; observacao?: string | null
  cultura?: string | null; cultivar?: string | null; populacao_plantas_ha?: number | null
  producao?: number | null; unidade_producao?: 'sc' | 't' | null
  /** Começou e ainda não terminou (data_hora é o início). */
  em_andamento?: boolean
  /** Quando terminou; vazio numa operação concluída = terminou no mesmo dia. */
  data_fim?: string | null
  /** Operações salvas juntas, uma por talhão. */
  lote_id?: string | null
  /** Outras variedades que entraram no plantio (sobra de bag). */
  sobras?: Sobra[] | null
  /** Terrestre, Avião ou Drone (vazio = terrestre, registros antigos). */
  modo_aplicacao?: 'Terrestre' | 'Avião' | 'Drone' | null
  /** Parâmetros de voo, só na aplicação aérea. Unidades no nome do campo. */
  aplicacao_aerea?: AplicacaoAerea | null
  /** Foto (ex.: relatório operacional da empresa aérea). */
  foto_path?: string | null
}
export type AplicacaoAerea = {
  /** Empresa aérea, ou "Própria". */
  empresa?: string; /** Prefixo do avião (PR-XXX) ou modelo do drone. */ aeronave?: string; piloto?: string
  altura_m?: number; faixa_m?: number; velocidade_kmh?: number
  /** Ponta ou atomizador (ex.: CP-11TT, Micronair AU5000). */ ponta?: string
  /** Classe de gota ASABE. */ gota?: string
  /** Hora em que terminou (HH:MM), no mesmo dia do início. */ termino?: string
}
/** Variedade que entrou numa parte pequena do talhão; as medidas são opcionais. */
export type Sobra = { cultivar: string; sementes?: string | null; area_ha?: number | null }
export type OperacaoProduto = Local & {
  id: string; operacao_id: string; insumo_id: string; dose_ha: number; unidade: string; quantidade_total?: number | null
}
export type Campo = Local & Apagavel & {
  id: string; data_hora: string; autor_id: string; talhao_id: string; ciclo_id?: string | null; tipo: string
  alvo?: string | null; nivel_encontrado?: number | null; unidade_nivel?: string | null; nivel_de_controle?: number | null
  urgencia?: 'Baixa' | 'Média' | 'Alta' | null; status: string; latitude?: number | null; longitude?: number | null
  descricao?: string | null; resolvido_em?: string | null
  gravidade?: 'Leve' | 'Média' | 'Alta' | null; quem_viu?: 'Equipe' | 'Vendedor' | 'Agrônomo' | null
  reaberto_em?: string | null; foto_path?: string | null
}
/** Estádio confirmado por alguém no campo. */
export type Estadio = Local & Apagavel & {
  id: string; data_hora: string; autor_id: string; talhao_id: string; ciclo_id?: string | null; estadio: string
}
/** Foto tirada no celular, guardada até subir para o servidor. */
export type FotoLocal = { path: string; blob: Blob; enviada: 0 | 1; criada_em: string }
export type EstoqueMov = Local & Apagavel & {
  id: string; data: string; autor_id: string; insumo_id: string; movimento: string; quantidade: number
  valor_total?: number | null; nota_fiscal?: string | null; fornecedor?: string | null; observacao?: string | null
}
export type Sede = { id: string; nome: string; latitude: number; longitude: number }
export type ClimaHora = { sede_id: string; hora: string; temperatura_c?: number | null; umidade_pct?: number | null; vento_kmh?: number | null; chuva_mm?: number | null }
export type Chuva = Local & Apagavel & {
  id: string; data: string; talhao_id?: string | null; sede_id?: string | null; milimetros: number; fonte: string; autor_id?: string | null; observacao?: string | null
}
export type Saldo = {
  insumo_id: string; nome: string; unidade: string; estoque_minimo?: number | null; saldo: number; custo_medio?: number | null
}

export const vivo = (x: { excluido_em?: string | null }) => !x.excluido_em
