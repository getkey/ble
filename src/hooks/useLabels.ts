import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { materialLabelKeys, toolLabelKeys } from '../aliases';
import type { Material, Tool } from '../types/tool';

export function useToolLabel(): (tool: Tool) => string {
	const { t } = useTranslation();
	return useCallback((tool) => t(toolLabelKeys[tool]), [t]);
}

export function useMaterialLabel(): (material: Material) => string {
	const { t } = useTranslation();
	return useCallback((material) => t(materialLabelKeys[material]), [t]);
}
