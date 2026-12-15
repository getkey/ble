import React, { Fragment, type FunctionComponent } from 'react';
import { useTranslation } from 'react-i18next';
import styled from '@emotion/styled';
import { ToastContainer, Zoom } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';

import { isRtlLanguage } from '../i18n';
import { EDITOR_TOAST_CONTAINER } from '../utils/toast';
import MenuBar from './MenuBar';
import ParamsBox from './ParamsBox';
import ToolBar from './ToolBar';
import ZoomButtons from './ZoomButtons';

const TopStuff = styled.div`
	position: relative;
	display: flex;
	flex-direction: column;
	align-items: flex-start;
`;

const DomApp: FunctionComponent = () => {
	const { i18n } = useTranslation();
	const rtl = isRtlLanguage(i18n.resolvedLanguage ?? i18n.language ?? 'en');

	return (
		<Fragment>
			<TopStuff>
				<MenuBar />
				<ToolBar />
				<ParamsBox />
			</TopStuff>
			<ZoomButtons />
			<ToastContainer
				containerId={EDITOR_TOAST_CONTAINER}
				position={rtl ? 'bottom-right' : 'bottom-left'}
				rtl={rtl}
				transition={Zoom} // less distracting
			/>
		</Fragment>
	);
};

export default DomApp;
