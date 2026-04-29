import {
  Dialog, DialogTitle, DialogContent, DialogActions,
  DialogContentText, Button, CircularProgress,
} from '@mui/material';

export default function ConfirmDialog({ open, title, message, confirmLabel, confirmColor, loading, onClose, onConfirm }) {
  return (
    <Dialog open={open} onClose={onClose}>
      <DialogTitle>{title}</DialogTitle>
      <DialogContent>
        <DialogContentText>{message}</DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={loading}>Cancel</Button>
        <Button
          onClick={onConfirm}
          variant="contained"
          color={confirmColor || 'primary'}
          disabled={loading}
        >
          {loading ? <CircularProgress size={20} /> : (confirmLabel || 'Confirm')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
