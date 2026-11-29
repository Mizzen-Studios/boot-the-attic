/*
 * sio-checkpoint-probe.inc - scratch-only mounted-disk SIO checkpoint probe.
 *
 * SPDX-License-Identifier: GPL-2.0-or-later
 *
 * This program is free software; you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation; either version 2 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program; if not, write to the Free Software
 * Foundation, Inc., 51 Franklin Street, Fifth Floor, Boston, MA 02110-1301, USA.
 *
 * Appended by build.sh to a scratch copy of Atari800 src/sio.c only when
 * A8_MOUNTED_SIO_PROBE=1. It relies on file-scope names defined in sio.c.
 */

int attic_a8_sio_quiet(void)
{
	return TransferStatus == SIO_NoFrame
		&& POKEY_DELAYED_SERIN_IRQ == 0
		&& POKEY_DELAYED_SEROUT_IRQ == 0
		&& POKEY_DELAYED_XMTDONE_IRQ == 0;
}

int attic_a8_sio_d1_io_result(void)
{
	return io_success[0];
}

void attic_a8_sio_set_d1_io_result(int v)
{
	io_success[0] = v;
}
