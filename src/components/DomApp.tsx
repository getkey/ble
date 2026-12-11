import React, { Fragment, type FunctionComponent } from 'react';
import styled from '@emotion/styled';
import { ToastContainer, Zoom } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';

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
	return (
		<Fragment>
			<TopStuff>
				<MenuBar />
				<ToolBar />
				<ParamsBox />
			</TopStuff>
			<ZoomButtons />
			<ToastContainer
				position="bottom-left"
				transition={Zoom} // less distracting
			/>
		</Fragment>
	);
};

export default DomApp;
