import Quill from 'quill';
import QuillTableUI from 'quill-table-ui';
import QuillTable from 'quill/modules/table';
import QuillToolbar from 'quill/modules/toolbar';

Quill.register({
  'modules/table': QuillTable,
  'modules/toolbar': QuillToolbar,
  'modules/tableUI': QuillTableUI
}, true);
